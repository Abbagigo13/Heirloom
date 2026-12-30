import hardhat from "hardhat";

import {
  ML_DSA_PRECOMPILE,
  SLH_DSA_PRECOMPILE,
  X_LAYER_CHAIN_ID
} from "./rehearsal.mjs";

const { ethers } = hardhat;

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Set ${name}`);
  return value;
}

function parseHash(value, label) {
  if (!/^0x[0-9a-fA-F]{64}$/.test(value)) {
    throw new Error(`${label} must be a 32-byte 0x hex value`);
  }
  return value;
}

function parsePublicKey(value, label, byteLength) {
  if (!/^0x[0-9a-fA-F]+$/.test(value)) {
    throw new Error(`${label} must be 0x hex`);
  }
  const bytes = ethers.getBytes(value);
  if (bytes.length !== byteLength) {
    throw new Error(`${label} must be ${byteLength} bytes`);
  }
  return ethers.hexlify(bytes);
}

async function main() {
  if (process.env.CONFIRM_DEPLOY !== "I_UNDERSTAND") {
    throw new Error("Set CONFIRM_DEPLOY=I_UNDERSTAND to authorize deployment");
  }

  const provider = new ethers.JsonRpcProvider(required("X_LAYER_RPC_URL"));
  try {
    const network = await provider.getNetwork();
    if (network.chainId !== X_LAYER_CHAIN_ID) {
      throw new Error(`Expected X Layer chain ID 196, got ${network.chainId}`);
    }

    const deployer = new ethers.Wallet(required("DEPLOYER_PRIVATE_KEY"), provider);
    const inactivitySeconds = Number(required("INACTIVITY_PERIOD_SECONDS"));
    const challengeSeconds = Number(required("CHALLENGE_PERIOD_SECONDS"));
    if (!Number.isInteger(inactivitySeconds) || inactivitySeconds <= 0) {
      throw new Error("INACTIVITY_PERIOD_SECONDS must be a positive integer");
    }
    if (!Number.isInteger(challengeSeconds) || challengeSeconds <= 0) {
      throw new Error("CHALLENGE_PERIOD_SECONDS must be a positive integer");
    }

    const ownerPublicKey = process.env.OWNER_PUBLIC_KEY;
    const heirPublicKey = process.env.HEIR_PUBLIC_KEY;
    const ownerKeyHash = ownerPublicKey
      ? ethers.keccak256(parsePublicKey(ownerPublicKey, "OWNER_PUBLIC_KEY", 1952))
      : parseHash(required("OWNER_KEY_HASH"), "OWNER_KEY_HASH");
    const heirKeyHash = heirPublicKey
      ? ethers.keccak256(parsePublicKey(heirPublicKey, "HEIR_PUBLIC_KEY", 32))
      : parseHash(required("HEIR_KEY_HASH"), "HEIR_KEY_HASH");

    const Vault = await ethers.getContractFactory("HeirloomVault", deployer);
    const vault = await Vault.deploy(
      ownerKeyHash,
      heirKeyHash,
      inactivitySeconds,
      challengeSeconds,
      ML_DSA_PRECOMPILE,
      SLH_DSA_PRECOMPILE
    );
    const transaction = vault.deploymentTransaction();
    const receipt = await transaction.wait();
    if (!receipt || receipt.status !== 1) throw new Error("Deployment failed");

    console.log(JSON.stringify({
      event: "vault_deployed",
      vault: await vault.getAddress(),
      transactionHash: receipt.hash,
      blockNumber: receipt.blockNumber,
      gasUsed: receipt.gasUsed.toString(),
      calldataBytes: (transaction.data.length - 2) / 2,
      chainId: network.chainId.toString(),
      ownerKeyHash,
      heirKeyHash,
      inactivitySeconds,
      challengeSeconds,
      mlDsaPrecompile: ML_DSA_PRECOMPILE,
      slhDsaPrecompile: SLH_DSA_PRECOMPILE
    }, null, 2));
  } finally {
    provider.destroy();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
