// Heir claim for a deployed HeirloomVault.
// Start:  node scripts/claim.mjs start <vault-address> <heir-key-file> <payout-address>
// Finish: node scripts/claim.mjs finish <vault-address>
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import hardhat from "hardhat";

import { heirClaimDigest, signDigest } from "./pq-signer.mjs";

const { ethers } = hardhat;

export async function startClaim({ vault, chainId, keyPath, payout }) {
  const [epoch, heirKeyHash] = await Promise.all([vault.epoch(), vault.heirKeyHash()]);
  // Random 64-bit claim ID; a timestamp could collide across heirs or retries.
  const claimId = ethers.toBigInt(ethers.randomBytes(8));
  const digest = heirClaimDigest({
    chainId,
    vault: await vault.getAddress(),
    claimId,
    payout,
    epoch
  });

  const { publicKey, signature } = await signDigest("slh-dsa", keyPath, digest);
  if (ethers.keccak256(publicKey) !== heirKeyHash) {
    throw new Error("This key file is not the heir key for this vault");
  }

  // Simulate first so a rejected claim costs no gas.
  await vault.startClaim.staticCall(claimId, payout, publicKey, signature);
  const transaction = await vault.startClaim(claimId, payout, publicKey, signature);
  return { claimId, receipt: await transaction.wait() };
}

export async function finishClaim({ vault }) {
  const claim = await vault.activeClaim();
  if (!claim.active) throw new Error("There is no active claim on this vault");

  await vault.claim.staticCall(claim.claimId);
  const transaction = await vault.claim(claim.claimId);
  return { payout: claim.payout, receipt: await transaction.wait() };
}

function when(seconds) {
  return new Date(Number(seconds) * 1000).toUTCString();
}

async function main([command, vaultAddress, keyPath, payoutAddress]) {
  const starting = command === "start" && vaultAddress && keyPath && payoutAddress;
  if (!starting && !(command === "finish" && vaultAddress)) {
    throw new Error(
      "Usage: claim.mjs start <vault> <heir-key-file> <payout-address> | claim.mjs finish <vault>"
    );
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

    // This wallet only pays gas. The heir's post-quantum key is what authorizes.
    const relayer = new ethers.Wallet(process.env.DEPLOYER_PRIVATE_KEY, provider);
    const vault = await ethers.getContractAt("HeirloomVault", address, relayer);

    if (starting) {
      const opensAt = (await vault.lastCheckIn()) + (await vault.inactivityPeriod());
      const { timestamp } = await provider.getBlock("latest");
      if (BigInt(timestamp) < opensAt) {
        throw new Error(`The owner is still active. Claims open after ${when(opensAt)}`);
      }
      const payout = ethers.getAddress(payoutAddress);
      const { claimId, receipt } = await startClaim({ vault, chainId, keyPath, payout });
      const claim = await vault.activeClaim();
      const finishAt = claim.startedAt + (await vault.challengePeriod());
      console.log(`Claim ${claimId} started. Transaction: ${receipt.hash}`);
      console.log(`Funds will go to ${payout}`);
      console.log(`Run "finish" after ${when(finishAt)}`);
    } else {
      const { payout, receipt } = await finishClaim({ vault });
      console.log(`Funds released to ${payout}. Transaction: ${receipt.hash}`);
    }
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
