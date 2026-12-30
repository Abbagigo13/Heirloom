import hardhat from "hardhat";

import {
  heirClaimDigest,
  loadPqSdk,
  ownerDigest,
  SDK_COMMIT
} from "./pq-signer.mjs";

const { ethers } = hardhat;

export const X_LAYER_CHAIN_ID = 196n;
export const ML_DSA_PRECOMPILE = "0x786c617965720000000000000000000000000100";
export const SLH_DSA_PRECOMPILE = "0x786c617965720000000000000000000000000101";

function emit(log, event, details = {}) {
  log(JSON.stringify({ event, ...details }));
}

async function recordTransaction(label, transactionPromise, log) {
  const transaction = await transactionPromise;
  const receipt = await transaction.wait();
  if (!receipt || receipt.status !== 1) {
    throw new Error(`${label} transaction failed`);
  }
  const calldataBytes = typeof transaction.data === "string"
    ? (transaction.data.length - 2) / 2
    : null;
  emit(log, label, {
    transactionHash: receipt.hash,
    blockNumber: receipt.blockNumber,
    gasUsed: receipt.gasUsed.toString(),
    calldataBytes
  });
  return { transaction, receipt };
}

function signDigest(module, secretKey, publicKey, digestHex) {
  const digest = ethers.getBytes(digestHex);
  const signature = module.sign(secretKey, digest);
  if (!module.verify(publicKey, digest, signature)) {
    throw new Error("Local signature verification failed");
  }
  return ethers.hexlify(signature);
}

function findEvent(contract, receipt, name) {
  for (const log of receipt.logs) {
    try {
      const parsed = contract.interface.parseLog(log);
      if (parsed?.name === name) return parsed;
    } catch {
      // Ignore logs emitted by other contracts.
    }
  }
  return null;
}

function waitSeconds(seconds) {
  return new Promise((resolve) => setTimeout(resolve, seconds * 1000));
}

export async function runRehearsal({
  provider,
  deployer,
  valueWei,
  inactivitySeconds = 60,
  challengeSeconds = 20,
  log = console.log
}) {
  if (!provider || !deployer) throw new Error("Provider and deployer are required");
  if (typeof valueWei !== "bigint" || valueWei <= 0n) {
    throw new Error("Rehearsal value must be a positive bigint");
  }
  if (!Number.isInteger(inactivitySeconds) || inactivitySeconds <= 0) {
    throw new Error("Inactivity period must be a positive integer");
  }
  if (!Number.isInteger(challengeSeconds) || challengeSeconds <= 0) {
    throw new Error("Challenge period must be a positive integer");
  }

  const network = await provider.getNetwork();
  if (network.chainId !== X_LAYER_CHAIN_ID) {
    throw new Error(`Expected X Layer chain ID 196, got ${network.chainId}`);
  }

  const { mlDsa, slhDsa } = await loadPqSdk();
  const ownerKeys = mlDsa.generate();
  let heirKeys;
  try {
    heirKeys = slhDsa.generate();
    const ownerPublicKey = ethers.hexlify(ownerKeys.publicKey);
    const heirPublicKey = ethers.hexlify(heirKeys.publicKey);
    const ownerKeyHash = ethers.keccak256(ownerKeys.publicKey);
    const heirKeyHash = ethers.keccak256(heirKeys.publicKey);

    emit(log, "rehearsal_start", {
      chainId: network.chainId.toString(),
      sdkCommit: SDK_COMMIT,
      inactivitySeconds,
      challengeSeconds,
      valueWei: valueWei.toString(),
      ownerKeyHash,
      heirKeyHash
    });

    const Vault = await ethers.getContractFactory("HeirloomVault", deployer);
    const vault = await Vault.deploy(
      ownerKeyHash,
      heirKeyHash,
      inactivitySeconds,
      challengeSeconds,
      ML_DSA_PRECOMPILE,
      SLH_DSA_PRECOMPILE
    );
    const deploymentTransaction = vault.deploymentTransaction();
    const deploymentReceipt = await deploymentTransaction.wait();
    if (!deploymentReceipt || deploymentReceipt.status !== 1) {
      throw new Error("Vault deployment failed");
    }
    const vaultAddress = await vault.getAddress();
    emit(log, "vault_deployed", {
      vault: vaultAddress,
      transactionHash: deploymentReceipt.hash,
      blockNumber: deploymentReceipt.blockNumber,
      gasUsed: deploymentReceipt.gasUsed.toString(),
      calldataBytes: (deploymentTransaction.data.length - 2) / 2
    });

    const deposit = await recordTransaction(
      "deposit",
      vault.deposit({ value: valueWei }),
      log
    );

    const checkInOneDigest = ownerDigest("check-in", {
      chainId: network.chainId,
      vault: vaultAddress,
      epoch: 1n,
      nonce: 1n
    });
    const checkInOneSignature = signDigest(
      mlDsa,
      ownerKeys.secretKey,
      ownerKeys.publicKey,
      checkInOneDigest
    );
    const checkInOne = await recordTransaction(
      "owner_check_in",
      vault.checkIn(ownerPublicKey, checkInOneSignature, 1),
      log
    );

    const withdrawalDigest = ownerDigest("withdraw", {
      chainId: network.chainId,
      vault: vaultAddress,
      epoch: 2n,
      nonce: 2n,
      to: deployer.address,
      amount: valueWei
    });
    const withdrawalSignature = signDigest(
      mlDsa,
      ownerKeys.secretKey,
      ownerKeys.publicKey,
      withdrawalDigest
    );
    const scheduledWithdrawal = await recordTransaction(
      "owner_withdrawal_scheduled",
      vault.withdraw(deployer.address, valueWei, ownerPublicKey, withdrawalSignature, 2),
      log
    );
    if (!(await vault.pendingWithdrawal()).active) {
      throw new Error("Owner withdrawal was not scheduled");
    }

    const cancelWithdrawalDigest = ownerDigest("cancel-withdrawal", {
      chainId: network.chainId,
      vault: vaultAddress,
      epoch: 2n,
      nonce: 3n,
      withdrawalNonce: 2n
    });
    const cancelWithdrawalSignature = signDigest(
      mlDsa,
      ownerKeys.secretKey,
      ownerKeys.publicKey,
      cancelWithdrawalDigest
    );
    const cancelledWithdrawal = await recordTransaction(
      "owner_withdrawal_cancelled",
      vault.cancelWithdrawal(ownerPublicKey, cancelWithdrawalSignature, 3),
      log
    );
    if ((await vault.pendingWithdrawal()).active) {
      throw new Error("Owner withdrawal was not cancelled");
    }

    emit(log, "waiting_for_inactivity", { seconds: inactivitySeconds + 2 });
    await waitSeconds(inactivitySeconds + 2);

    const firstClaimDigest = heirClaimDigest({
      chainId: network.chainId,
      vault: vaultAddress,
      claimId: 1n,
      payout: deployer.address,
      epoch: 2n
    });
    const firstClaimSignature = signDigest(
      slhDsa,
      heirKeys.secretKey,
      heirKeys.publicKey,
      firstClaimDigest
    );
    const firstClaim = await recordTransaction(
      "heir_claim_started",
      vault.startClaim(1, deployer.address, heirPublicKey, firstClaimSignature),
      log
    );
    if (!(await vault.activeClaim()).active) {
      throw new Error("First claim did not become active");
    }

    const checkInTwoDigest = ownerDigest("check-in", {
      chainId: network.chainId,
      vault: vaultAddress,
      epoch: 2n,
      nonce: 4n
    });
    const checkInTwoSignature = signDigest(
      mlDsa,
      ownerKeys.secretKey,
      ownerKeys.publicKey,
      checkInTwoDigest
    );
    const checkInTwo = await recordTransaction(
      "owner_check_in_cancelled_claim",
      vault.checkIn(ownerPublicKey, checkInTwoSignature, 4),
      log
    );
    if ((await vault.activeClaim()).active || (await vault.epoch()) !== 3n) {
      throw new Error("Owner check-in did not cancel the claim and advance the epoch");
    }

    emit(log, "waiting_for_second_inactivity", { seconds: inactivitySeconds + 2 });
    await waitSeconds(inactivitySeconds + 2);

    const secondClaimDigest = heirClaimDigest({
      chainId: network.chainId,
      vault: vaultAddress,
      claimId: 2n,
      payout: deployer.address,
      epoch: 3n
    });
    const secondClaimSignature = signDigest(
      slhDsa,
      heirKeys.secretKey,
      heirKeys.publicKey,
      secondClaimDigest
    );
    const secondClaim = await recordTransaction(
      "second_heir_claim_started",
      vault.startClaim(2, deployer.address, heirPublicKey, secondClaimSignature),
      log
    );

    emit(log, "waiting_for_challenge", { seconds: challengeSeconds + 2 });
    await waitSeconds(challengeSeconds + 2);

    const completedClaim = await recordTransaction(
      "heir_claim_completed",
      vault.claim(2),
      log
    );
    const claimedEvent = findEvent(vault, completedClaim.receipt, "Claimed");
    if (!claimedEvent || claimedEvent.args.amount !== valueWei) {
      throw new Error("Claimed event did not release the expected amount");
    }

    const remainingBalance = await provider.getBalance(vaultAddress);
    if (remainingBalance !== 0n) {
      throw new Error(`Vault still holds ${remainingBalance} wei after claim`);
    }

    const summary = {
      vault: vaultAddress,
      chainId: network.chainId.toString(),
      sdkCommit: SDK_COMMIT,
      valueWei: valueWei.toString(),
      remainingBalance: remainingBalance.toString(),
      deploymentGas: deploymentReceipt.gasUsed.toString(),
      depositGas: deposit.receipt.gasUsed.toString(),
      firstCheckInGas: checkInOne.receipt.gasUsed.toString(),
      withdrawalGas: scheduledWithdrawal.receipt.gasUsed.toString(),
      withdrawalCancellationGas: cancelledWithdrawal.receipt.gasUsed.toString(),
      firstClaimGas: firstClaim.receipt.gasUsed.toString(),
      cancellationGas: checkInTwo.receipt.gasUsed.toString(),
      secondClaimGas: secondClaim.receipt.gasUsed.toString(),
      completionGas: completedClaim.receipt.gasUsed.toString(),
      finalBlock: await provider.getBlockNumber()
    };
    emit(log, "rehearsal_complete", summary);
    return summary;
  } finally {
    ownerKeys.secretKey.fill(0);
    heirKeys?.secretKey.fill(0);
  }
}
