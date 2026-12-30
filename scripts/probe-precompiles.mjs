import { createHash } from "node:crypto";

import hardhat from "hardhat";

import { loadPqSdk, SDK_COMMIT } from "./pq-signer.mjs";

const rpcUrl = process.env.X_LAYER_RPC_URL;
if (!rpcUrl) throw new Error("Set X_LAYER_RPC_URL to an X Layer mainnet RPC endpoint");

const provider = new hardhat.ethers.JsonRpcProvider(rpcUrl);
try {
  const { chainId } = await provider.getNetwork();
  if (chainId !== 196n) {
    throw new Error(`Expected X Layer mainnet chain ID 196, got ${chainId}`);
  }
  const startBlock = await provider.getBlockNumber();
  console.log(`X Layer mainnet: chainId=${chainId}, block=${startBlock}, sdk=${SDK_COMMIT}`);

  const { mlDsa, slhDsa } = await loadPqSdk();
  await probeScheme("ML-DSA-65", mlDsa);
  await probeScheme("SLH-DSA-SHA2-128s", slhDsa);
  const endBlock = await provider.getBlockNumber();
  console.log(`Probe complete: block range ${startBlock}-${endBlock}`);
} finally {
  provider.destroy();
}

async function probeScheme(name, sdk) {
  const { secretKey, publicKey } = sdk.generate();
  const message = new Uint8Array(
    createHash("sha256").update(`Heirloom X Layer precompile probe: ${name}`).digest()
  );
  try {
    const signature = sdk.sign(secretKey, message);
    if (!sdk.verify(publicKey, message, signature)) {
      throw new Error(`${name} local verification failed`);
    }

    const encodeInput = (value) => name === "ML-DSA-65"
      ? sdk.encodeVerifyInput(publicKey, signature, value)
      : sdk.encodeVerifyInput(publicKey, value, signature);
    const validInput = encodeInput(message);
    if (!sdk.verifyInput(validInput)) {
      throw new Error(`${name} local calldata verification failed`);
    }
    const validOutput = await providerCall(sdk.ethCallRequest(validInput));
    if (sdk.decodeOutput(validOutput) !== true) {
      throw new Error(`${name} precompile rejected a locally valid signature`);
    }

    const alteredMessage = message.slice();
    alteredMessage[0] ^= 1;
    const alteredInput = encodeInput(alteredMessage);
    const alteredOutput = await providerCall(sdk.ethCallRequest(alteredInput));
    if (sdk.decodeOutput(alteredOutput) !== false) {
      throw new Error(`${name} precompile accepted an altered message`);
    }

    console.log(`${name}: valid signature accepted; altered message rejected`);
  } finally {
    secretKey.fill(0);
  }
}

async function providerCall(transaction) {
  return provider.send("eth_call", [transaction, "latest"]);
}
