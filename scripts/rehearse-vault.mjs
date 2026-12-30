import hardhat from "hardhat";

import { runRehearsal } from "./rehearsal.mjs";

const { ethers } = hardhat;

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Set ${name}`);
  return value;
}

async function main() {
  if (process.env.CONFIRM_REHEARSAL !== "I_UNDERSTAND") {
    throw new Error("Set CONFIRM_REHEARSAL=I_UNDERSTAND to authorize the rehearsal");
  }
  if (!process.env.XLAYER_PQC_JS_DIR) {
    throw new Error("Set XLAYER_PQC_JS_DIR to the pinned X Layer SDK pqc/js directory");
  }

  const valueWei = BigInt(required("REHEARSAL_VALUE_WEI"));
  const maximumValue = ethers.parseEther("0.01");
  if (valueWei <= 0n || valueWei > maximumValue) {
    throw new Error("REHEARSAL_VALUE_WEI must be greater than 0 and no more than 0.01 OKB");
  }

  const inactivitySeconds = Number(process.env.REHEARSAL_INACTIVITY_SECONDS ?? 60);
  const challengeSeconds = Number(process.env.REHEARSAL_CHALLENGE_SECONDS ?? 20);
  const provider = new ethers.JsonRpcProvider(required("X_LAYER_RPC_URL"));
  try {
    const deployer = new ethers.Wallet(required("DEPLOYER_PRIVATE_KEY"), provider);
    await runRehearsal({
      provider,
      deployer,
      valueWei,
      inactivitySeconds,
      challengeSeconds
    });
  } finally {
    provider.destroy();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
