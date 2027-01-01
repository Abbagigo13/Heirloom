// Pure wallet-detection logic shared by the browser wallet module and its Node tests.
// No DOM or provider access lives here.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.HeirloomWalletCore = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const CHAIN = Object.freeze({
    id: 196,
    hexId: "0xc4",
    name: "X Layer",
    currency: { name: "OKB", symbol: "OKB", decimals: 18 },
    rpcUrls: ["https://rpc.xlayer.tech"],
    explorerBase: "https://web3.okx.com/explorer/xlayer",
    addParams: {
      chainId: "0xc4",
      chainName: "X Layer",
      nativeCurrency: { name: "OKB", symbol: "OKB", decimals: 18 },
      rpcUrls: ["https://rpc.xlayer.tech"],
      blockExplorerUrls: ["https://www.okx.com/web3/explorer/xlayer"]
    }
  });

  // Order matters: installed wallets render in this order, then any other
  // EIP-6963 wallets in the order the browser announced them.
  const CATALOG = Object.freeze([
    { id: "okx", rdns: "com.okex.wallet", name: "OKX Wallet", keyword: "okx", installUrl: "https://www.okx.com/web3/wallet" },
    { id: "rabby", rdns: "io.rabby", name: "Rabby Wallet", keyword: "rabby", installUrl: "https://rabby.io" },
    { id: "subwallet", rdns: "subwallet.app", name: "SubWallet", keyword: "subwallet", installUrl: "https://www.subwallet.app" },
    { id: "phantom", rdns: "app.phantom", name: "Phantom", keyword: "phantom", installUrl: "https://phantom.com/download" },
    { id: "metamask", rdns: "io.metamask", name: "MetaMask", keyword: "metamask", installUrl: "https://metamask.io/download" }
  ]);

  function matchKnown(name, rdns) {
    const rid = String(rdns || "").toLowerCase();
    const lname = String(name || "").toLowerCase();
    for (const entry of CATALOG) {
      if (rid && (rid === entry.rdns || rid.includes(entry.keyword))) return entry;
    }
    for (const entry of CATALOG) {
      if (lname && lname.includes(entry.keyword)) return entry;
    }
    return null;
  }

  // EIP-1193 legacy flags. Wallets often keep isMetaMask set alongside their
  // own flag, so specific flags are checked before MetaMask.
  function detectLegacy(flags) {
    const f = flags || {};
    if (f.isRabby) return "rabby";
    if (f.isSubWallet) return "subwallet";
    if (f.isOkxWallet) return "okx";
    if (f.isPhantom) return "phantom";
    if (f.isMetaMask) return "metamask";
    return "generic";
  }

  // Combine EIP-6963 announcements with legacy injected providers.
  // announced: [{ info: { uuid, name, icon, rdns }, provider }]
  // injected:  [{ knownId, provider }]  (already filtered for identity duplicates)
  function resolveWallets(announced, injected) {
    const installed = [];
    const seenKnown = new Set();
    const seenKeys = new Set();

    for (const item of announced || []) {
      const info = (item && item.info) || {};
      const key = info.rdns || info.uuid || info.name;
      if (!key || seenKeys.has(key)) continue;
      seenKeys.add(key);
      const known = matchKnown(info.name, info.rdns);
      if (known && seenKnown.has(known.id)) continue;
      if (known) seenKnown.add(known.id);
      installed.push({
        source: "eip6963",
        knownId: known ? known.id : null,
        name: info.name || (known ? known.name : "Browser wallet"),
        rdns: info.rdns || null,
        uuid: info.uuid || null,
        icon: info.icon || null,
        provider: item.provider,
        key: `eip6963:${key}`
      });
    }

    for (const item of injected || []) {
      if (!item || !item.provider) continue;
      const knownId = item.knownId && item.knownId !== "generic" ? item.knownId : null;
      if (knownId && seenKnown.has(knownId)) continue;
      const known = knownId ? CATALOG.find((entry) => entry.id === knownId) : null;
      if (known) seenKnown.add(known.id);
      const key = `injected:${knownId || "generic"}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      installed.push({
        source: "injected",
        knownId,
        name: known ? known.name : "Browser wallet",
        rdns: known ? known.rdns : null,
        uuid: null,
        icon: null,
        provider: item.provider,
        key
      });
    }

    const missing = CATALOG
      .filter((entry) => !seenKnown.has(entry.id))
      .map((entry) => ({ id: entry.id, name: entry.name, rdns: entry.rdns, installUrl: entry.installUrl }));

    // Known wallets follow the catalog order (OKX, Rabby, SubWallet, Phantom,
    // MetaMask); any other EIP-6963 wallet keeps its announcement order after them.
    const rank = (entry) => {
      const index = CATALOG.findIndex((item) => item.id === entry.knownId);
      return index === -1 ? CATALOG.length : index;
    };
    installed.sort((a, b) => rank(a) - rank(b));

    return { installed, missing };
  }

  function catalogEntry(id) {
    return CATALOG.find((entry) => entry.id === id) || null;
  }

  function chainIdToNumber(chainId) {
    if (typeof chainId === "number") return Number.isFinite(chainId) ? chainId : null;
    if (typeof chainId === "bigint") return Number(chainId);
    const text = String(chainId == null ? "" : chainId).trim();
    if (!text) return null;
    try {
      return Number(BigInt(text));
    } catch {
      return null;
    }
  }

  function isXLayerChain(chainId) {
    return chainIdToNumber(chainId) === CHAIN.id;
  }

  function isUnknownChainError(error) {
    if (!error) return false;
    const code = error.code != null ? error.code : (error.data && error.data.originalError && error.data.originalError.code);
    if (code === 4902) return true;
    const message = String(error.message || (error.data && error.data.message) || "");
    return /unrecognized chain|unknown chain|add.*chain|chain.*not.*added/i.test(message);
  }

  return {
    CHAIN,
    CATALOG,
    matchKnown,
    detectLegacy,
    resolveWallets,
    catalogEntry,
    chainIdToNumber,
    isXLayerChain,
    isUnknownChainError
  };
});
