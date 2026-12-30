import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmod, mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import hardhat from "hardhat";

const { getBytes, keccak256 } = hardhat.ethers;

import {
  heirClaimDigest,
  generateKeyFile,
  loadPqSdk,
  ownerDigest,
  signDigest,
  SDK_COMMIT
} from "./pq-signer.mjs";

test("signs and locally verifies real owner and heir digests", async () => {
  const { mlDsa, slhDsa } = await loadPqSdk();
  assert.equal(SDK_COMMIT, "82c58dda7632e152fcd47093e54093a62cacabfe");

  const context = {
    chainId: 196n,
    vault: "0x0000000000000000000000000000000000000012",
    epoch: 1n,
    nonce: 3n
  };
  const ownerMessage = getBytes(ownerDigest("check-in", context));
  const ownerKeys = mlDsa.generate();
  let heirKeys;
  try {
    const ownerSignature = mlDsa.sign(ownerKeys.secretKey, ownerMessage);
    assert.equal(mlDsa.verify(ownerKeys.publicKey, ownerMessage, ownerSignature), true);
    assert.equal(
      mlDsa.verify(ownerKeys.publicKey, getBytes(keccak256(ownerMessage)), ownerSignature),
      false
    );

    const heirMessage = getBytes(
      heirClaimDigest({
        chainId: 196n,
        vault: context.vault,
        claimId: 7n,
        payout: "0x0000000000000000000000000000000000000034",
        epoch: context.epoch
      })
    );
    heirKeys = slhDsa.generate();
    const heirSignature = slhDsa.sign(heirKeys.secretKey, heirMessage);
    assert.equal(slhDsa.verify(heirKeys.publicKey, heirMessage, heirSignature), true);
    assert.equal(
      slhDsa.verify(heirKeys.publicKey, getBytes(keccak256(heirMessage)), heirSignature),
      false
    );

    const mlInput = mlDsa.encodeVerifyInput(
      ownerKeys.publicKey,
      ownerSignature,
      ownerMessage
    );
    const slhInput = slhDsa.encodeVerifyInput(
      heirKeys.publicKey,
      heirMessage,
      heirSignature
    );
    assert.equal(mlDsa.verifyInput(mlInput), true);
    assert.equal(slhDsa.verifyInput(slhInput), true);
  } finally {
    ownerKeys.secretKey.fill(0);
    heirKeys?.secretKey.fill(0);
  }
});

test("binds owner operation digests to their arguments", () => {
  const base = {
    chainId: 196n,
    vault: "0x0000000000000000000000000000000000000012",
    epoch: 4n,
    nonce: 10n,
    to: "0x0000000000000000000000000000000000000034",
    amount: 25n
  };
  const original = ownerDigest("withdraw", base);
  assert.notEqual(ownerDigest("withdraw", { ...base, amount: 26n }), original);
  assert.notEqual(
    ownerDigest("withdraw", {
      ...base,
      to: "0x0000000000000000000000000000000000000056"
    }),
    original
  );
  assert.notEqual(ownerDigest("check-in", base), original);
});

test("writes private key files securely and signs digests with them", async () => {
  const directory = await mkdtemp(join(tmpdir(), "heirloom-pq-"));
  const keyPath = join(directory, "owner.json");
  try {
    const generated = await generateKeyFile("ml-dsa", keyPath);
    if (process.platform !== "win32") {
      assert.equal((await stat(keyPath)).mode & 0o077, 0);
    }

    const digest = ownerDigest("check-in", {
      chainId: 196n,
      vault: "0x0000000000000000000000000000000000000012",
      epoch: 1n,
      nonce: 3n
    });
    const signed = await signDigest("ml-dsa", keyPath, digest);
    assert.equal(signed.publicKey, generated.publicKey);

    const { mlDsa } = await loadPqSdk();
    assert.equal(
      mlDsa.verify(
        getBytes(signed.publicKey),
        getBytes(digest),
        getBytes(signed.signature)
      ),
      true
    );

    if (process.platform === "win32") {
      execFileSync("icacls", [keyPath, "/grant", "BUILTIN\\Users:(R)"], {
        stdio: "ignore",
        windowsHide: true
      });
    } else {
      await chmod(keyPath, 0o644);
    }
    await assert.rejects(
      signDigest("ml-dsa", keyPath, digest),
      /permissions must be restricted/
    );
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
