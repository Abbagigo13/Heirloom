const { describe, it } = require("mocha");
const hardhat = require("hardhat");

const enabled = process.env.RUN_XLAYER_REHEARSAL === "1";

(enabled ? describe : describe.skip)("HeirloomVault live X Layer rehearsal", function () {
  this.timeout(300000);

  it("completes the vault lifecycle with real post-quantum signatures", async function () {
    const { runRehearsal } = await import("../scripts/rehearsal.mjs");
    const [deployer] = await hardhat.ethers.getSigners();
    const valueWei = BigInt(process.env.REHEARSAL_VALUE_WEI ?? "1000000000000");
    if (valueWei <= 0n || valueWei > hardhat.ethers.parseEther("0.01")) {
      throw new Error("REHEARSAL_VALUE_WEI must be greater than 0 and no more than 0.01 OKB");
    }

    const summary = await runRehearsal({
      provider: hardhat.ethers.provider,
      deployer,
      valueWei,
      inactivitySeconds: Number(process.env.REHEARSAL_INACTIVITY_SECONDS ?? 60),
      challengeSeconds: Number(process.env.REHEARSAL_CHALLENGE_SECONDS ?? 20)
    });

    if (summary.remainingBalance !== "0") {
      throw new Error("Rehearsal vault still has a balance");
    }
  });
});
