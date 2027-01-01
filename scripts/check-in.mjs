// Signs and submits an owner check-in for a deployed HeirloomVault.
// Usage: node scripts/check-in.mjs <vault-address> <owner-key-file>
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import hardhat from "hardhat";

import { ownerDigest, signDigest } from "./pq-signer.mjs";

const { ethers } = hardhat;

export async function checkIn({ vault, chainId, keyPath }) {
  const [epoch, ownerKeyHash] = await Promise.all([vault.epoch(), vault.ownerKeyHash()]);
  // Replay protection comes from the epoch; the nonce must be unique per signature.
  // Use a random 64-bit value so two relayers submitting in the same second cannot collide.
  const nonce = ethers.toBigInt(ethers.randomBytes(8));
  const digest = ownerDigest("check-in", {
    chainId,
    vault: await vault.getAddress(),
    epoch,
    nonce
  });

  const { publicKey, signature } = await signDigest("ml-dsa", keyPath, digest);
  if (ethers.keccak256(publicKey) !== ownerKeyHash) {
    throw new Error("This key file is not the owner key for this vault");
  }

  // Simulate first so a bad signature costs no gas.
  await vault.checkIn.staticCall(publicKey, signature, nonce);
  const transaction = await vault.checkIn(publicKey, signature, nonce);
  return transaction.wait();
}

async function main([vaultAddress, keyPath]) {
  if (!vaultAddress || !keyPath) {
    throw new Error("Usage: node scripts/check-in.mjs <vault-address> <owner-key-file>");
  }
  for (const name of ["X_LAYER_RPC_URL", "DEPLOYER_PRIVATE_KEY"]) {
    if (!process.env[name]) throw new Error(`Set ${name} in .env`);
  }

  const provider = new ethers.JsonRpcProvider(process.env.X_LAYER_RPC_URL);
  try {
    const { chainId } = await provider.getNetwork();
    if (chainId !== 196n) throw new Error(`Expected X Layer chain ID 196, got ${chainId}`);
    const address = ethers.getAddress(vaultAddress);
    if ((await provider.getCode(address)) === "0x") {
      throw new Error("No contract found at that vault address");
    }

    // This wallet only pays gas. The post-quantum key is what authorizes.
    const relayer = new ethers.Wallet(process.env.DEPLOYER_PRIVATE_KEY, provider);
    const vault = await ethers.getContractAt("HeirloomVault", address, relayer);
    const receipt = await checkIn({ vault, chainId, keyPath });

    const nextDeadline = (await vault.lastCheckIn()) + (await vault.inactivityPeriod());
    console.log(`Checked in. Transaction: ${receipt.hash}`);
    console.log(`Check in again before ${new Date(Number(nextDeadline) * 1000).toUTCString()}`);
  } finally {
    provider.destroy();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.shortMessage ?? error.message);
    process.exitCode = 1;
  });
}
