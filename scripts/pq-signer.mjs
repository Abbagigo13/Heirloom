import { execFileSync } from "node:child_process";
import { readFile, stat, unlink, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import hardhat from "hardhat";

export const SDK_COMMIT = "82c58dda7632e152fcd47093e54093a62cacabfe";

const { AbiCoder, getAddress, getBytes, hexlify, keccak256 } = hardhat.ethers;
const abiCoder = AbiCoder.defaultAbiCoder();
const scriptDir = dirname(fileURLToPath(import.meta.url));

const WINDOWS_RESTRICT_ACL_SCRIPT = String.raw`
$ErrorActionPreference = 'Stop'
$path = $env:HEIRLOOM_KEY_PATH
$sid = [System.Security.Principal.WindowsIdentity]::GetCurrent().User
$acl = Get-Acl -LiteralPath $path
$acl.SetAccessRuleProtection($true, $false)
foreach ($rule in @($acl.Access)) {
  $ruleSid = $rule.IdentityReference.Translate([System.Security.Principal.SecurityIdentifier]).Value
  if ($ruleSid -ne $sid.Value) { [void]$acl.RemoveAccessRule($rule) }
}
$allow = New-Object System.Security.AccessControl.FileSystemAccessRule(
  $sid,
  [System.Security.AccessControl.FileSystemRights]::FullControl,
  [System.Security.AccessControl.AccessControlType]::Allow
)
[void]$acl.SetAccessRule($allow)
Set-Acl -LiteralPath $path -AclObject $acl
`;

const WINDOWS_READ_ACL_SCRIPT = String.raw`
$ErrorActionPreference = 'Stop'
$path = $env:HEIRLOOM_KEY_PATH
$sid = [System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value
$acl = Get-Acl -LiteralPath $path
$access = @($acl.Access | ForEach-Object {
  [pscustomobject]@{
    sid = $_.IdentityReference.Translate([System.Security.Principal.SecurityIdentifier]).Value
    rights = $_.FileSystemRights.ToString()
    inherited = [bool]$_.IsInherited
  }
})
[pscustomobject]@{ currentSid = $sid; access = $access } | ConvertTo-Json -Depth 4 -Compress
`;

function runWindowsAclScript(script, filePath) {
  const encoded = Buffer.from(script, "utf16le").toString("base64");
  return execFileSync(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-EncodedCommand", encoded],
    {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      windowsHide: true,
      env: { ...process.env, HEIRLOOM_KEY_PATH: filePath }
    }
  ).trim();
}

async function restrictKeyFilePermissions(filePath) {
  if (process.platform === "win32") {
    runWindowsAclScript(WINDOWS_RESTRICT_ACL_SCRIPT, filePath);
  }
}

async function assertKeyFilePermissions(filePath) {
  if (process.platform === "win32") {
    const result = JSON.parse(runWindowsAclScript(WINDOWS_READ_ACL_SCRIPT, filePath));
    const allowed = result.access.length === 1
      && result.access[0].sid === result.currentSid
      && result.access[0].inherited === false
      && result.access[0].rights === "FullControl";
    if (!allowed) {
      throw new Error("Signing-key file permissions must be restricted to its owner");
    }
    return;
  }

  const keyStats = await stat(filePath);
  if ((keyStats.mode & 0o077) !== 0) {
    throw new Error("Signing-key file permissions must be restricted to its owner");
  }
}

export function ownerDigest(action, fields) {
  const { chainId, vault, epoch, nonce } = fields;
  const commonTypes = ["string", "uint256", "address", "uint64", "uint64"];
  const commonValues = [
    `Heirloom:${action}`,
    chainId,
    getAddress(vault),
    epoch,
    nonce
  ];

  switch (action) {
    case "check-in":
      return hash(commonTypes, commonValues);
    case "replace-heir":
      return hash(
        [...commonTypes, "bytes32"],
        [...commonValues, fields.newHeirKeyHash]
      );
    case "withdraw":
      return hash(
        [...commonTypes, "address", "uint256"],
        [...commonValues, getAddress(fields.to), fields.amount]
      );
    case "cancel-withdrawal":
      return hash(
        [...commonTypes, "uint64"],
        [...commonValues, fields.withdrawalNonce]
      );
    default:
      throw new Error(`Unsupported owner operation: ${action}`);
  }
}

export function heirClaimDigest({ chainId, vault, claimId, payout, epoch }) {
  return hash(
    ["string", "uint256", "address", "uint64", "address", "uint64"],
    [
      "Heirloom:claim",
      chainId,
      getAddress(vault),
      claimId,
      getAddress(payout),
      epoch
    ]
  );
}

function hash(types, values) {
  return keccak256(abiCoder.encode(types, values));
}

export async function loadPqSdk() {
  const sdkDir = resolve(
    process.env.XLAYER_PQC_JS_DIR ??
      resolve(scriptDir, "../vendor/xlayer-sdk/pqc/js")
  );
  const actualCommit = execFileSync(
    "git",
    ["-C", sdkDir, "rev-parse", "HEAD"],
    { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }
  ).trim();
  if (actualCommit !== SDK_COMMIT) {
    throw new Error(
      `Expected X Layer SDK commit ${SDK_COMMIT}, found ${actualCommit}`
    );
  }

  const [mlDsa, slhDsa] = await Promise.all([
    import(pathToFileURL(resolve(sdkDir, "ml-dsa/index.js")).href),
    import(pathToFileURL(resolve(sdkDir, "slh-dsa/index.js")).href)
  ]);
  return { mlDsa, slhDsa };
}

export async function generateKeyFile(algorithm, outputPath) {
  const sdk = await loadPqSdk();
  const module = getAlgorithmModule(sdk, algorithm);
  const { secretKey, publicKey } = module.generate();
  const secretKeyFile = JSON.stringify({
    algorithm,
    secretKey: hexlify(secretKey)
  });

  try {
    await writeFile(outputPath, secretKeyFile, {
      encoding: "utf8",
      flag: "wx",
      mode: 0o600
    });
    await restrictKeyFilePermissions(outputPath);
  } catch (error) {
    await unlink(outputPath).catch(() => {});
    throw error;
  } finally {
    secretKey.fill(0);
  }

  return {
    algorithm,
    publicKey: hexlify(publicKey),
    publicKeyHash: keccak256(publicKey)
  };
}

export async function signDigest(algorithm, keyPath, digestHex) {
  const sdk = await loadPqSdk();
  const module = getAlgorithmModule(sdk, algorithm);
  const digest = getBytes(digestHex);
  if (digest.length !== 32) throw new Error("Digest must be exactly 32 bytes");

  await assertKeyFilePermissions(keyPath);
  const keyFile = JSON.parse(await readFile(keyPath, "utf8"));
  if (keyFile.algorithm !== algorithm || typeof keyFile.secretKey !== "string") {
    throw new Error("Signing-key file does not match the requested algorithm");
  }

  const secretKey = getBytes(keyFile.secretKey);
  keyFile.secretKey = "";
  try {
    const publicKey = module.getPublicKey(secretKey);
    const signature = module.sign(secretKey, digest);
    if (!module.verify(publicKey, digest, signature)) {
      throw new Error("SDK rejected its generated signature");
    }
    return {
      algorithm,
      publicKey: hexlify(publicKey),
      signature: hexlify(signature)
    };
  } finally {
    secretKey.fill(0);
  }
}

function getAlgorithmModule(sdk, algorithm) {
  if (algorithm === "ml-dsa") return sdk.mlDsa;
  if (algorithm === "slh-dsa") return sdk.slhDsa;
  throw new Error(`Unsupported signature algorithm: ${algorithm}`);
}

async function main(args) {
  const [command, algorithm, ...rest] = args;
  if (command === "generate" && rest.length === 1) {
    console.log(JSON.stringify(await generateKeyFile(algorithm, rest[0])));
    return;
  }
  if (command === "sign" && rest.length === 2) {
    console.log(JSON.stringify(await signDigest(algorithm, rest[0], rest[1])));
    return;
  }
  if (command === "digest") {
    const [action, ...values] = [algorithm, ...rest];
    if (action === "claim") {
      if (values.length !== 5) {
        throw new Error("Claim digest requires chain ID, vault, claim ID, payout, and epoch");
      }
      console.log(heirClaimDigest({
        chainId: BigInt(values[0]),
        vault: values[1],
        claimId: BigInt(values[2]),
        payout: values[3],
        epoch: BigInt(values[4])
      }));
      return;
    }

    if (values.length < 4) {
      throw new Error("Digest command is missing required arguments");
    }
    const [chainId, vault, epoch, nonce, ...operationValues] = values;
    const common = { chainId: BigInt(chainId), vault, epoch: BigInt(epoch), nonce: BigInt(nonce) };
    if (action === "check-in" && operationValues.length === 0) {
      console.log(ownerDigest(action, common));
      return;
    }
    if (action === "replace-heir" && operationValues.length === 1) {
      console.log(ownerDigest(action, { ...common, newHeirKeyHash: operationValues[0] }));
      return;
    }
    if (action === "withdraw" && operationValues.length === 2) {
      console.log(ownerDigest(action, {
        ...common,
        to: operationValues[0],
        amount: BigInt(operationValues[1])
      }));
      return;
    }
    if (action === "cancel-withdrawal" && operationValues.length === 1) {
      console.log(ownerDigest(action, { ...common, withdrawalNonce: BigInt(operationValues[0]) }));
      return;
    }
  }
  throw new Error(
    "Usage: pq-signer.mjs generate <ml-dsa|slh-dsa> <new-key-file> | sign <ml-dsa|slh-dsa> <key-file> <32-byte-digest-hex> | digest <check-in|replace-heir|withdraw|cancel-withdrawal> <chain-id> <vault> <epoch> <nonce> [operation args] | digest claim <chain-id> <vault> <claim-id> <payout> <epoch>"
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
