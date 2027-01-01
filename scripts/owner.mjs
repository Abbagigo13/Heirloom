// Owner actions for a deployed HeirloomVault.
//   status         <vault>
//   withdraw       <vault> <owner-key-file> <to-address> <amount-okb>
//   cancel         <vault> <owner-key-file>
//   execute        <vault>
//   replace-heir   <vault> <owner-key-file> <new-heir-key-hash>
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import hardhat from "hardhat";

import { ownerDigest, signDigest } from "./pq-signer.mjs";

const { ethers } = hardhat;

async function authorize({ vault, chainId, keyPath, action, fields = {} }) {
  const [epoch, ownerKeyHash] = await Promise.all([vault.epoch(), vault.ownerKeyHash()]);
  // Each owner nonce can be used once. Pick a random 64-bit value rather than a
  // timestamp, so two scripts started in the same millisecond cannot collide.
  const nonce = ethers.toBigInt(ethers.randomBytes(8));
  const digest = ownerDigest(action, {
    ...fields,
    chainId,
    vault: await vault.getAddress(),
    epoch,
    nonce
  });
  const { publicKey, signature } = await signDigest("ml-dsa", keyPath, digest);
  if (ethers.keccak256(publicKey) !== ownerKeyHash) {
    throw new Error("This key file is not the owner key for this vault");
  }
  return { publicKey, signature, nonce };
}

// Simulate first so a rejected action costs no gas.
async function send(method, args) {
  await method.staticCall(...args);
  const transaction = await method(...args);
  return transaction.wait();
}

export async function withdraw({ vault, chainId, keyPath, to, amount }) {
  const signed = await authorize({
    vault, chainId, keyPath, action: "withdraw", fields: { to, amount }
  });
  return send(vault.withdraw, [to, amount, signed.publicKey, signed.signature, signed.nonce]);
}

export async function cancel({ vault, chainId, keyPath }) {
  const pending = await vault.pendingWithdrawal();
  if (!pending.active) throw new Error("There is no pending withdrawal");
  const signed = await authorize({
    vault, chainId, keyPath, action: "cancel-withdrawal",
    fields: { withdrawalNonce: pending.nonce }
  });
  return send(vault.cancelWithdrawal, [signed.publicKey, signed.signature, signed.nonce]);
}

export async function execute({ vault }) {
  return send(vault.executeWithdrawal, []);
}

export async function replaceHeir({ vault, chainId, keyPath, newHeirKeyHash }) {
  if (!ethers.isHexString(newHeirKeyHash, 32) || newHeirKeyHash === ethers.ZeroHash) {
    throw new Error("The new heir hash must be a 32-byte 0x value");
  }
  const signed = await authorize({
    vault, chainId, keyPath, action: "replace-heir", fields: { newHeirKeyHash }
  });
  return send(vault.replaceHeir, [
    newHeirKeyHash, signed.publicKey, signed.signature, signed.nonce
  ]);
}

const when = (seconds) => new Date(Number(seconds) * 1000).toUTCString();

async function printStatus(vault, provider) {
  const [balance, heir, lastCheckIn, inactivity, challenge, pending, claim] = await Promise.all([
    provider.getBalance(await vault.getAddress()),
    vault.heirKeyHash(),
    vault.lastCheckIn(),
    vault.inactivityPeriod(),
    vault.challengePeriod(),
    vault.pendingWithdrawal(),
    vault.activeClaim()
  ]);
  console.log(`Balance:        ${ethers.formatEther(balance)} OKB`);
  console.log(`Heir key hash:  ${heir}`);
  console.log(`Check in before ${when(lastCheckIn + inactivity)}`);
  console.log(pending.active
    ? `Withdrawal:     ${ethers.formatEther(pending.amount)} OKB to ${pending.to}, executable after ${when(pending.scheduledAt + challenge)}`
    : "Withdrawal:     none pending");
  console.log(claim.active
    ? `HEIR CLAIM ACTIVE to ${claim.payout}. Check in to cancel it.`
    : "Heir claim:     none");
}

async function main([command, vaultAddress, keyPath, first, second]) {
  const needed = { status: 0, execute: 0, cancel: 1, "replace-heir": 2, withdraw: 3 }[command];
  const given = [keyPath, first, second].filter(Boolean).length;
  if (needed === undefined || !vaultAddress || given !== needed) {
    throw new Error(
      "Usage: owner.mjs status <vault> | withdraw <vault> <key-file> <to> <amount-okb> | cancel <vault> <key-file> | execute <vault> | replace-heir <vault> <key-file> <new-heir-hash>"
    );
  }
  if (!process.env.X_LAYER_RPC_URL) throw new Error("Set X_LAYER_RPC_URL in .env");

  const provider = new ethers.JsonRpcProvider(process.env.X_LAYER_RPC_URL);
  try {
    const { chainId } = await provider.getNetwork();
    if (chainId !== 196n) throw new Error(`Expected X Layer chain ID 196, got ${chainId}`);
    const address = ethers.getAddress(vaultAddress);
    if ((await provider.getCode(address)) === "0x") {
      throw new Error("No contract found at that vault address");
    }

    let runner = provider;
    if (command !== "status") {
      if (!process.env.DEPLOYER_PRIVATE_KEY) throw new Error("Set DEPLOYER_PRIVATE_KEY in .env");
      // This wallet only pays gas. The owner's post-quantum key is what authorizes.
      runner = new ethers.Wallet(process.env.DEPLOYER_PRIVATE_KEY, provider);
    }
    const vault = await ethers.getContractAt("HeirloomVault", address, runner);

    if (command === "status") return await printStatus(vault, provider);

    let receipt;
    if (command === "withdraw") {
      const to = ethers.getAddress(first);
      receipt = await withdraw({ vault, chainId, keyPath, to, amount: ethers.parseEther(second) });
    } else if (command === "cancel") {
      receipt = await cancel({ vault, chainId, keyPath });
    } else if (command === "execute") {
      receipt = await execute({ vault });
    } else {
      receipt = await replaceHeir({ vault, chainId, keyPath, newHeirKeyHash: first });
    }
    console.log(`Done: ${command}. Transaction: ${receipt.hash}`);
    await printStatus(vault, provider);
  } finally {
    provider.destroy();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.revert?.name ?? error.shortMessage ?? error.message);
    process.exitCode = 1;
  });
}
