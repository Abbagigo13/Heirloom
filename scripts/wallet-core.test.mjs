// Unit tests for the pure wallet-detection logic in web/wallet-core.js.
// Run with: npm run test:web
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const core = require("../web/wallet-core.js");

const providerA = { request: async () => {} };
const providerB = { request: async () => {} };

test("X Layer chain constants match the mainnet network", () => {
  assert.equal(core.CHAIN.id, 196);
  assert.equal(core.CHAIN.hexId, "0xc4");
  assert.equal(core.CHAIN.addParams.chainId, "0xc4");
  assert.deepEqual(core.CHAIN.addParams.nativeCurrency, { name: "OKB", symbol: "OKB", decimals: 18 });
  assert.deepEqual(core.CHAIN.addParams.rpcUrls, ["https://rpc.xlayer.tech"]);
  assert.deepEqual(core.CHAIN.addParams.blockExplorerUrls, ["https://www.okx.com/web3/explorer/xlayer"]);
});

test("with nothing installed every catalog wallet is listed as missing, in catalog order", () => {
  const { installed, missing } = core.resolveWallets([], []);
  assert.equal(installed.length, 0);
  assert.deepEqual(missing.map((item) => item.id), ["okx", "rabby", "subwallet", "phantom", "metamask"]);
  assert.deepEqual(missing.map((item) => item.name), ["OKX Wallet", "Rabby Wallet", "SubWallet", "Phantom", "MetaMask"]);
  for (const item of missing) assert.match(item.installUrl, /^https:\/\//);
});

test("EIP-6963 wallets are listed as installed and removed from missing", () => {
  const announced = [
    { info: { uuid: "1", name: "Phantom", icon: "data:image/svg+xml;utf8,phantom", rdns: "app.phantom" }, provider: providerA },
    { info: { uuid: "2", name: "OKX Wallet", icon: "data:image/svg+xml;utf8,okx", rdns: "com.okex.wallet" }, provider: providerB }
  ];
  const { installed, missing } = core.resolveWallets(announced, []);
  assert.deepEqual(installed.map((item) => item.knownId), ["okx", "phantom"]);
  assert.deepEqual(installed.map((item) => item.source), ["eip6963", "eip6963"]);
  assert.equal(installed[0].icon, "data:image/svg+xml;utf8,okx");
  assert.equal(installed[0].provider, providerB);
  assert.deepEqual(missing.map((item) => item.id), ["rabby", "subwallet", "metamask"]);
});

test("installed wallets come first and legacy injected wallets fill in the rest", () => {
  const announced = [
    { info: { uuid: "1", name: "Rabby Wallet", icon: "data:image/svg+xml;utf8,rabby", rdns: "io.rabby" }, provider: providerA }
  ];
  const { installed, missing } = core.resolveWallets(announced, [
    { knownId: "metamask", provider: providerB },
    { knownId: "generic", provider: {} }
  ]);
  assert.deepEqual(installed.map((item) => item.name), ["Rabby Wallet", "MetaMask", "Browser wallet"]);
  assert.deepEqual(installed.map((item) => item.source), ["eip6963", "injected", "injected"]);
  assert.deepEqual(missing.map((item) => item.id), ["okx", "subwallet", "phantom"]);
});

test("an injected wallet that is also announced is not listed twice", () => {
  const announced = [
    { info: { uuid: "1", name: "OKX Wallet", icon: "data:x", rdns: "com.okex.wallet" }, provider: providerA }
  ];
  const { installed } = core.resolveWallets(announced, [{ knownId: "okx", provider: providerA }, { knownId: "okx", provider: providerB }]);
  assert.equal(installed.length, 1);
  assert.equal(installed[0].source, "eip6963");
  assert.equal(installed[0].provider, providerA);
});

test("duplicate announcements are collapsed by rdns", () => {
  const info = { uuid: "1", name: "OKX Wallet", icon: "data:x", rdns: "com.okex.wallet" };
  const { installed } = core.resolveWallets([{ info, provider: providerA }, { info: { ...info, uuid: "2" }, provider: providerB }], []);
  assert.equal(installed.length, 1);
  assert.equal(installed[0].provider, providerA);
});

test("unknown EIP-6963 wallets are installed entries without a catalog match", () => {
  const announced = [
    { info: { uuid: "9", name: "Frame", icon: "data:image/svg+xml;utf8,frame", rdns: "sh.frame" }, provider: providerA }
  ];
  const { installed, missing } = core.resolveWallets(announced, []);
  assert.equal(installed.length, 1);
  assert.equal(installed[0].name, "Frame");
  assert.equal(installed[0].knownId, null);
  assert.equal(installed[0].rdns, "sh.frame");
  assert.equal(installed[0].key, "eip6963:sh.frame");
  assert.equal(missing.length, 5);
});

test("matchKnown recognizes wallets by rdns or by name", () => {
  assert.equal(core.matchKnown("Some Label", "com.okex.wallet").id, "okx");
  assert.equal(core.matchKnown("MetaMask", "unknown.rdns").id, "metamask");
  assert.equal(core.matchKnown("SubWallet", "subwallet.app").id, "subwallet");
  assert.equal(core.matchKnown("Rabby", "io.rabby").id, "rabby");
  assert.equal(core.matchKnown("Phantom", "app.phantom").id, "phantom");
  assert.equal(core.matchKnown("Frame", "sh.frame"), null);
  assert.equal(core.matchKnown("", ""), null);
});

test("detectLegacy prefers the specific wallet flag over isMetaMask", () => {
  assert.equal(core.detectLegacy({ isMetaMask: true, isOkxWallet: true }), "okx");
  assert.equal(core.detectLegacy({ isMetaMask: true, isRabby: true }), "rabby");
  assert.equal(core.detectLegacy({ isMetaMask: true, isSubWallet: true }), "subwallet");
  assert.equal(core.detectLegacy({ isMetaMask: true, isPhantom: true }), "phantom");
  assert.equal(core.detectLegacy({ isMetaMask: true }), "metamask");
  assert.equal(core.detectLegacy({}), "generic");
  assert.equal(core.detectLegacy(), "generic");
});

test("chain ID helpers accept hex, decimal, number and bigint", () => {
  assert.equal(core.chainIdToNumber("0xc4"), 196);
  assert.equal(core.chainIdToNumber("0xC4"), 196);
  assert.equal(core.chainIdToNumber("0x1"), 1);
  assert.equal(core.chainIdToNumber(196), 196);
  assert.equal(core.chainIdToNumber(196n), 196);
  assert.equal(core.chainIdToNumber("196"), 196);
  assert.equal(core.chainIdToNumber(""), null);
  assert.equal(core.chainIdToNumber(null), null);
  assert.equal(core.chainIdToNumber("not-a-number"), null);

  assert.equal(core.isXLayerChain("0xc4"), true);
  assert.equal(core.isXLayerChain(196), true);
  assert.equal(core.isXLayerChain(196n), true);
  assert.equal(core.isXLayerChain("0x1"), false);
  assert.equal(core.isXLayerChain(null), false);
});

test("unknown-chain errors are recognized for the add-chain fallback", () => {
  assert.equal(core.isUnknownChainError({ code: 4902 }), true);
  assert.equal(core.isUnknownChainError({ data: { originalError: { code: 4902 } } }), true);
  assert.equal(core.isUnknownChainError({ message: "Unrecognized chain ID \"0xc4\". Try adding the chain using wallet_addEthereumChain first." }), true);
  assert.equal(core.isUnknownChainError({ code: 4001, message: "User rejected the request." }), false);
  assert.equal(core.isUnknownChainError(null), false);
});

test("catalogEntry resolves known wallets only", () => {
  assert.equal(core.catalogEntry("okx").name, "OKX Wallet");
  assert.equal(core.catalogEntry("metamask").rdns, "io.metamask");
  assert.equal(core.catalogEntry("walletconnect"), null);
  assert.equal(core.catalogEntry("generic"), null);
});
