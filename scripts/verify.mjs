// Read-only verification of the Heirloom mainnet deployment and rehearsal.
// Usage: npm run verify            (uses https://rpc.xlayer.tech by default)
//        X_LAYER_RPC_URL=... npm run verify
//        XLAYER_PQC_JS_DIR=/path/to/xlayer-sdk/pqc/js npm run verify   (adds live precompile probe)
//
// Nothing in this script signs or submits a transaction.
import { execFileSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import hardhat from "hardhat";

const { ethers } = hardhat;

const RPC_URL = process.env.X_LAYER_RPC_URL || "https://rpc.xlayer.tech";
const CHAIN_ID = 196n;

// X Layer mainnet post-quantum precompiles.
const ML_DSA_PRECOMPILE = "0x786C617965720000000000000000000000000100";
const SLH_DSA_PRECOMPILE = "0x786C617965720000000000000000000000000101";

const MAIN = {
  label: "Mainnet vault",
  address: "0x35565436AFeF372f11e8f8ad9718038FD0d596aa",
  ownerKeyHash: "0xa9c246b3fe46fec3234abdf829fee17c399b3286ba9e076c8a14b56963798da8",
  heirKeyHash: "0x7641a3949d1b96af83bda897ce2c06a3bdee13fefd9f35e7a6f402b49cc36cb0",
  inactivityPeriod: 7776000n,
  challengePeriod: 2592000n,
  minEpoch: 2n,
  deployTx: "0x85ec91ffcdbe534ffb4a83e74af7c3d0a942355573427361a8310a339f002c43",
  checkInTx: "0x4f6623847c34e9e0766f1e27c5e45bd96659270e6e02c09726734a8f150df1c9"
};

const REHEARSAL = {
  label: "Rehearsal vault",
  address: "0x24015Cc5F16e4e913DE62b7023d07a986C4891C0",
  minEpoch: 3n,
  txs: [
    ["Rehearsal deposit", "0xe2dae78e27a8fcff0fcc8dcdf49140c205a1b45f3d0076dfc4634372a3910a1a", "deposit"],
    ["Rehearsal check-in", "0xbd5572143071668be5fac4e741b388803ab8f472ff762711751f5973e1b0d005", "checkIn"],
    ["Rehearsal withdrawal scheduled", "0xd88da1db974e520a7d982e26991ffb47aac3dbcdf7383421f018573e33f92614", "withdraw"],
    ["Rehearsal withdrawal cancelled", "0x930ee7754359bdce2fa96797140ab87b37390fa48b1a4ebf9fc7f5f47874967d", "cancelWithdrawal"],
    ["Rehearsal claim 1 started", "0x50c6362b1bb5865695e6946ff684ee0000d04b8136d8d539e898fd78e1e61254", "startClaim"],
    ["Rehearsal claim 1 cancelled by check-in", "0x678cb787901f7906cb4c8fdf4b9079220c01736fb75307c0d0c467a3b5e64577", "checkIn"],
    ["Rehearsal claim 2 started", "0xe8cea7dd261b9f554191dda14a13a7da35ea4beabf920e7b1a990e491bf7df61", "startClaim"],
    ["Rehearsal claim 2 paid out", "0x4b12410c3016c3af84be1bb86c23e6999c492b7b31b0a225d8a196d83af41250", "claim"]
  ]
};

const ABI = [
  "function ownerKeyHash() view returns (bytes32)",
  "function heirKeyHash() view returns (bytes32)",
  "function inactivityPeriod() view returns (uint64)",
  "function challengePeriod() view returns (uint64)",
  "function lastCheckIn() view returns (uint64)",
  "function epoch() view returns (uint64)",
  "function activeClaim() view returns (bool active, uint64 startedAt, uint64 claimId, address payout, uint64 epoch)",
  "function pendingWithdrawal() view returns (bool active, uint64 scheduledAt, uint64 nonce, address to, uint256 amount)",
  "function checkIn(bytes ownerPublicKey, bytes ownerSignature, uint64 nonce)",
  "function startClaim(uint64 claimId, address payout, bytes heirPublicKey, bytes heirSignature)",
  "function claim(uint64 claimId)",
  "function withdraw(address to, uint256 amount, bytes ownerPublicKey, bytes ownerSignature, uint64 nonce)",
  "function cancelWithdrawal(bytes ownerPublicKey, bytes ownerSignature, uint64 nonce)",
  "function executeWithdrawal()",
  "function replaceHeir(bytes32 newHeirKeyHash, bytes ownerPublicKey, bytes ownerSignature, uint64 nonce)",
  "event CheckedIn(address indexed relayer, uint64 epoch)",
  "event ClaimStarted(uint64 indexed claimId, address indexed payout, uint64 epoch)",
  "event Claimed(uint64 indexed claimId, address indexed payout, uint256 amount)"
];
const iface = new ethers.Interface(ABI);

const OWNER_PUBLIC_KEY_BYTES = 1952;
const OWNER_SIGNATURE_BYTES = 3309;
const HEIR_PUBLIC_KEY_BYTES = 32;
const HEIR_SIGNATURE_BYTES = 7856;

let failures = 0;
let checks = 0;

function report(ok, label, detail = "") {
  checks += 1;
  if (!ok) failures += 1;
  const tag = ok ? "PASS" : "FAIL";
  console.log(`[${tag}] ${label}${detail ? ` - ${detail}` : ""}`);
  return ok;
}

function skip(label, detail = "") {
  console.log(`[SKIP] ${label}${detail ? ` - ${detail}` : ""}`);
}

const short = (value) => `${String(value).slice(0, 10)}...`;

const provider = new ethers.JsonRpcProvider(RPC_URL);
let exitCode = 0;

try {
  console.log(`Verifying Heirloom on chain ${CHAIN_ID} via ${RPC_URL}`);
  const network = await provider.getNetwork();
  if (!report(network.chainId === CHAIN_ID, "RPC is X Layer mainnet (chain ID 196)", `got ${network.chainId}`)) {
    throw new Error("Wrong network");
  }
  const startBlock = await provider.getBlockNumber();
  console.log(`Block ${startBlock}`);

  const depositValues = [];
  const mainNumeric = {};

  await verifyVault(MAIN, mainNumeric);
  await verifyVault(REHEARSAL, {});

  // Mainnet deploy transaction: the contract address in the receipt must match.
  await verifyTx(MAIN, MAIN.deployTx, "deploy", mainNumeric, depositValues);

  // Mainnet check-in: decode the owner ML-DSA public key from calldata and
  // check its keccak256 against the immutable ownerKeyHash read from the vault.
  await verifyTx(MAIN, MAIN.checkInTx, "checkIn", mainNumeric, depositValues);
  await verifyCheckedInEpoch(MAIN, MAIN.checkInTx, 2n);

  for (const [label, hash, kind] of REHEARSAL.txs) {
    await verifyTx(REHEARSAL, hash, kind, {}, depositValues);
  }

  // Rehearsal covered two claim starts; both must carry a key that hashes to
  // the vault's heirKeyHash, and the last one must have paid out the deposit.
  for (const [label, hash, kind] of REHEARSAL.txs) {
    if (kind !== "startClaim") continue;
    const tx = await provider.getTransaction(hash);
    const parsed = iface.parseTransaction({ data: tx.data });
    const heirHash = await vaultContract(REHEARSAL).heirKeyHash();
    report(
      ethers.keccak256(parsed.args.heirPublicKey) === heirHash,
      `${label}: heir public key hashes to heirKeyHash`
    );
  }
  const claimPaid = REHEARSAL.txs.find((entry) => entry[2] === "claim");
  const paidReceipt = await provider.getTransactionReceipt(claimPaid[1]);
  const claimedLog = paidReceipt.logs
    .map((log) => { try { return iface.parseLog(log); } catch { return null; } })
    .find((log) => log && log.name === "Claimed");
  const paidAmount = claimedLog ? claimedLog.args.amount : 0n;
  report(
    depositValues.length > 0 && paidAmount === depositValues[0] && paidAmount > 0n,
    "Rehearsal claim paid out the full deposit",
    `${paidAmount} wei`
  );

  const rehearsalBalance = await provider.getBalance(REHEARSAL.address);
  report(rehearsalBalance === 0n, "Rehearsal vault balance is 0 after payout", `${rehearsalBalance} wei`);

  const mainContract = vaultContract(MAIN);
  const [mainBalance, lastCheckIn, inactivity, activeClaim, pending] = await Promise.all([
    provider.getBalance(MAIN.address),
    mainContract.lastCheckIn(),
    mainContract.inactivityPeriod(),
    mainContract.activeClaim(),
    mainContract.pendingWithdrawal()
  ]);
  console.log(
    `Mainnet vault: balance ${ethers.formatEther(mainBalance)} OKB, ` +
    `owner claimable after ${new Date(Number(lastCheckIn + inactivity) * 1000).toISOString()}`
  );
  report(!activeClaim.active, "Mainnet vault has no active heir claim");
  report(!pending.active, "Mainnet vault has no pending owner withdrawal");

  // Live precompile probe. Requires the pinned OKX PQC SDK checkout.
  if (process.env.XLAYER_PQC_JS_DIR) {
    console.log("Running live precompile probe (signs with a throwaway key, read-only eth_call)...");
    try {
      execFileSync(process.execPath, [resolve(dirname(fileURLToPath(import.meta.url)), "probe-precompiles.mjs")], {
        stdio: "inherit",
        env: { ...process.env, X_LAYER_RPC_URL: RPC_URL }
      });
      report(true, "Live precompiles accepted valid and rejected altered signatures (ML-DSA-65, SLH-DSA-SHA2-128s)");
    } catch (error) {
      report(false, "Live precompile probe failed", error?.message ?? "");
    }
  } else {
    skip("Live precompile probe", "set XLAYER_PQC_JS_DIR to the pinned SDK's pqc/js directory to include it");
  }

  const endBlock = await provider.getBlockNumber();
  console.log(`\n${checks - failures}/${checks} checks passed (blocks ${startBlock}-${endBlock}).`);
  if (failures > 0) {
    console.log(`${failures} check(s) failed.`);
    exitCode = 1;
  }
} catch (error) {
  console.error(error?.shortMessage ?? error?.message ?? error);
  exitCode = 1;
} finally {
  provider.destroy();
}

process.exitCode = exitCode;

function vaultContract(vault) {
  return new ethers.Contract(vault.address, ABI, provider);
}

async function verifyVault(vault, out) {
  const code = await provider.getCode(vault.address);
  report(code !== "0x", `${vault.label} has contract code at ${vault.address}`, `${(code.length - 2) / 2} bytes`);
  if (code === "0x") return;

  const contract = vaultContract(vault);
  const [ownerKeyHash, heirKeyHash, inactivity, challenge, lastCheckIn, epoch] = await Promise.all([
    contract.ownerKeyHash(),
    contract.heirKeyHash(),
    contract.inactivityPeriod(),
    contract.challengePeriod(),
    contract.lastCheckIn(),
    contract.epoch()
  ]);

  report(ownerKeyHash !== ethers.ZeroHash, `${vault.label}: ownerKeyHash is set`, short(ownerKeyHash));
  report(heirKeyHash !== ethers.ZeroHash, `${vault.label}: heirKeyHash is set`, short(heirKeyHash));
  report(epoch >= vault.minEpoch, `${vault.label}: epoch >= ${vault.minEpoch}`, `epoch ${epoch}`);
  report(lastCheckIn > 0n, `${vault.label}: lastCheckIn recorded`, new Date(Number(lastCheckIn) * 1000).toISOString());
  report(inactivity > 0n && challenge > 0n, `${vault.label}: periods set`, `inactivity ${inactivity}s, challenge ${challenge}s`);

  out.ownerKeyHash = ownerKeyHash;
  out.heirKeyHash = heirKeyHash;
  out.epoch = epoch;

  if (vault.ownerKeyHash) {
    report(ownerKeyHash === vault.ownerKeyHash, `${vault.label}: ownerKeyHash matches the published value`);
  }
  if (vault.heirKeyHash) {
    report(heirKeyHash === vault.heirKeyHash, `${vault.label}: heirKeyHash matches the published value`);
  }
  if (vault.inactivityPeriod) {
    report(inactivity === vault.inactivityPeriod, `${vault.label}: inactivity period is 90 days`, `${inactivity}s`);
  }
  if (vault.challengePeriod) {
    report(challenge === vault.challengePeriod, `${vault.label}: challenge period is 30 days`, `${challenge}s`);
  }
}

async function verifyTx(vault, hash, kind, out, depositValues) {
  let tx;
  let receipt;
  try {
    [tx, receipt] = await Promise.all([provider.getTransaction(hash), provider.getTransactionReceipt(hash)]);
  } catch {
    report(false, `${vault.label} tx ${short(hash)} is readable`);
    return;
  }
  const ok = report(receipt !== null && receipt.status === 1, `${vault.label} tx ${short(hash)} mined and succeeded`, `block ${receipt?.blockNumber ?? "?"}`);
  if (!ok) return;

  if (kind === "deploy") {
    report(tx.to === null, `${vault.label} deploy tx is a contract creation`);
    report(receipt.contractAddress === vault.address, `${vault.label} deploy tx created ${vault.address}`, `receipt says ${receipt.contractAddress}`);
    return;
  }

  report(tx.to && tx.to.toLowerCase() === vault.address.toLowerCase(), `${vault.label} tx ${short(hash)} targets the vault`);

  if (kind === "deposit") {
    report(tx.value > 0n, `${vault.label} deposit carried value`, `${tx.value} wei`);
    depositValues.push(tx.value);
    return;
  }

  const parsed = iface.parseTransaction({ data: tx.data });
  const okName = report(parsed && parsed.name === kind, `${vault.label} tx ${short(hash)} calls ${kind}`, parsed?.name ?? "unparsed");
  if (!okName) return;

  if (kind === "checkIn") {
    const { ownerPublicKey, ownerSignature } = parsed.args;
    const expected = vault.ownerKeyHash ?? out.ownerKeyHash;
    report(ownerPublicKey.length - 2 === OWNER_PUBLIC_KEY_BYTES * 2, `${vault.label} check-in carries a ${OWNER_PUBLIC_KEY_BYTES}-byte ML-DSA-65 public key`);
    report(ownerSignature.length - 2 === OWNER_SIGNATURE_BYTES * 2, `${vault.label} check-in carries a ${OWNER_SIGNATURE_BYTES}-byte ML-DSA-65 signature`);
    if (expected) {
      report(ethers.keccak256(ownerPublicKey) === expected, `${vault.label} check-in: ML-DSA-65 public key hashes to ownerKeyHash`);
    }
  } else if (kind === "startClaim") {
    const { heirPublicKey, heirSignature, payout } = parsed.args;
    const expected = vault.heirKeyHash ?? out.heirKeyHash;
    report(heirPublicKey.length - 2 === HEIR_PUBLIC_KEY_BYTES * 2, `${vault.label} claim carries a ${HEIR_PUBLIC_KEY_BYTES}-byte SLH-DSA public key`);
    report(heirSignature.length - 2 === HEIR_SIGNATURE_BYTES * 2, `${vault.label} claim carries a ${HEIR_SIGNATURE_BYTES}-byte SLH-DSA signature`);
    report(payout !== ethers.ZeroAddress, `${vault.label} claim names a payout address`, short(payout));
    if (expected) {
      report(ethers.keccak256(heirPublicKey) === expected, `${vault.label} claim: SLH-DSA public key hashes to heirKeyHash`);
    }
  } else if (kind === "withdraw") {
    const { ownerPublicKey, ownerSignature, amount } = parsed.args;
    const expected = vault.ownerKeyHash ?? out.ownerKeyHash;
    report(ownerPublicKey.length - 2 === OWNER_PUBLIC_KEY_BYTES * 2 && ownerSignature.length - 2 === OWNER_SIGNATURE_BYTES * 2, `${vault.label} withdrawal authorized by an ML-DSA-65 key and signature`);
    report(amount > 0n, `${vault.label} withdrawal amount is nonzero`, `${amount} wei`);
    if (expected) {
      report(ethers.keccak256(ownerPublicKey) === expected, `${vault.label} withdrawal: ML-DSA-65 public key hashes to ownerKeyHash`);
    }
  } else if (kind === "cancelWithdrawal") {
    const { ownerPublicKey, ownerSignature } = parsed.args;
    const expected = vault.ownerKeyHash ?? out.ownerKeyHash;
    report(ownerPublicKey.length - 2 === OWNER_PUBLIC_KEY_BYTES * 2 && ownerSignature.length - 2 === OWNER_SIGNATURE_BYTES * 2, `${vault.label} cancellation authorized by an ML-DSA-65 key and signature`);
    if (expected) {
      report(ethers.keccak256(ownerPublicKey) === expected, `${vault.label} cancellation: ML-DSA-65 public key hashes to ownerKeyHash`);
    }
  } else if (kind === "claim") {
    report(parsed.args.claimId > 0n, `${vault.label} claim call names a claim ID`, `claimId ${parsed.args.claimId}`);
  }
}

async function verifyCheckedInEpoch(vault, hash, expectedEpoch) {
  const receipt = await provider.getTransactionReceipt(hash);
  const log = receipt.logs
    .map((entry) => { try { return iface.parseLog(entry); } catch { return null; } })
    .find((entry) => entry && entry.name === "CheckedIn");
  report(Boolean(log) && log.args.epoch === expectedEpoch, `${vault.label} check-in emitted CheckedIn(epoch=${expectedEpoch})`, log ? `epoch ${log.args.epoch}` : "event not found");
}
