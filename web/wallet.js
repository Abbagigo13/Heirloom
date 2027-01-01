// Browser wallet connector for Heirloom: EIP-6963 discovery, a chooser modal,
// X Layer network switching and a small state controller. No keys ever touch
// this file; every signature happens inside the user's wallet extension.
(function () {
  "use strict";

  const core = window.HeirloomWalletCore;
  if (!core) {
    console.error("Heirloom wallet: wallet-core.js did not load.");
    return;
  }

  const STORAGE_KEY = "heirloom.wallet.connection.v1";

  // ---- Wallet icons (used when a wallet is not installed or sends no icon) ----
  const svg = (markup) => `data:image/svg+xml;utf8,${encodeURIComponent(markup)}`;

  const ICONS = {
    okx: svg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" rx="10" fill="#000"/><g fill="#fff"><rect x="10" y="10" width="6" height="6"/><rect x="24" y="10" width="6" height="6"/><rect x="17" y="17" width="6" height="6"/><rect x="10" y="24" width="6" height="6"/><rect x="24" y="24" width="6" height="6"/></g></svg>`),
    rabby: svg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" rx="10" fill="#fff"/><ellipse cx="14.2" cy="12.6" rx="3.6" ry="8" fill="#8697FF" transform="rotate(-16 14.2 12.6)"/><ellipse cx="25.8" cy="12.6" rx="3.6" ry="8" fill="#8697FF" transform="rotate(16 25.8 12.6)"/><circle cx="20" cy="24.5" r="9.3" fill="#4C79FF"/><circle cx="16.4" cy="23.4" r="1.6" fill="#fff"/><circle cx="23.6" cy="23.4" r="1.6" fill="#fff"/><path d="M20 26.6 18.6 29.4h2.8L20 26.6Z" fill="#fff"/></svg>`),
    subwallet: svg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" rx="10" fill="#2C72FF"/><path d="M27.4 13.6c-1.6-2.2-4.2-3.3-7.5-3.3-4.4 0-7.4 2.3-7.4 5.6 0 6.7 15.3 4.2 15.3 11.2 0 3.2-3 5.4-7.6 5.4-3.6 0-6.6-1.4-8.5-4" fill="none" stroke="#fff" stroke-width="4.4" stroke-linecap="round"/></svg>`),
    phantom: svg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" rx="10" fill="#AB9FF2"/><path d="M12 32V20.5C12 15.8 15.6 12 20 12s8 3.8 8 8.5V32l-2.7-1.9L22.6 32 20 30.1 17.4 32l-2.7-1.9L12 32Z" fill="#fff"/><circle cx="17" cy="21.4" r="1.8" fill="#AB9FF2"/><circle cx="23" cy="21.4" r="1.8" fill="#AB9FF2"/></svg>`),
    metamask: svg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" rx="10" fill="#f4f1ea"/><g stroke="#f4f1ea" stroke-width="0.6" stroke-linejoin="round"><polygon points="33.5,7.5 21.6,16.2 23.8,11.1" fill="#E17726"/><polygon points="6.5,7.5 18.3,16.3 16.2,11.1" fill="#E27625"/><polygon points="29.4,26.8 26,31.4 33.1,33.4 35.2,26.9" fill="#E27625"/><polygon points="4.8,26.9 6.9,33.4 14,31.4 10.6,26.8" fill="#E27625"/><polygon points="13.7,18.8 11.9,21.7 19,22 18.8,14.5" fill="#E27625"/><polygon points="26.3,18.8 21.1,14.4 21,22 28.1,21.7" fill="#E27625"/><polygon points="14,31.4 18.4,29.3 14.7,26.6" fill="#D5BFB2"/><polygon points="21.6,29.3 26,31.4 25.3,26.6" fill="#D5BFB2"/><polygon points="18.4,29.3 21.6,29.3 22.2,32.2 20,30.9 17.8,32.2" fill="#233447"/><polygon points="26,31.4 25.3,26.6 29.4,32.6 28.5,28.4" fill="#233447" opacity=".5"/><polygon points="14,31.4 14.7,26.6 10.6,26.8" fill="#CD6228"/></g></svg>`),
    walletconnect: svg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" rx="10" fill="#3B99FC"/><path d="M12.6 16.8c4.1-4 10.7-4 14.8 0l-1.9 1.9c-3-3-8-3-11 0l-1.9-1.9Zm-2.6 2.6 1.8 1.8c1.9-1.9 5.1-1.9 7 0l1.8-1.8c-2.9-2.8-7.7-2.8-10.6 0Zm4.4 4.3 1.8 1.8c.9-.9 2.3-.9 3.2 0l1.8-1.8c-1.9-1.8-4.9-1.8-6.8 0Z" fill="#fff"/></svg>`),
    generic: svg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" rx="10" fill="#1c1c1c"/><rect x="8.5" y="12" width="23" height="16" rx="3.5" fill="none" stroke="#fff" stroke-width="2"/><path d="M8.5 17.2h23" stroke="#fff" stroke-width="2"/><circle cx="26.4" cy="23.2" r="1.5" fill="#fff"/></svg>`)
  };

  function iconFor(entry) {
    if (entry && entry.icon) return entry.icon;
    return (entry && entry.knownId && ICONS[entry.knownId]) || ICONS.generic;
  }

  // ---- Modal styles (mirrors the supplied dark wallet chooser) ----
  const STYLES = `
.hlw-backdrop{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(8,8,8,.62);-webkit-backdrop-filter:blur(7px);backdrop-filter:blur(7px);font-family:'Manrope',Arial,sans-serif}
.hlw-backdrop[hidden]{display:none}
.hlw-modal{position:relative;width:min(430px,100%);max-height:min(86vh,760px);overflow:auto;padding:26px 22px 18px;border:1px solid #1f1f1f;border-radius:22px;background:#0c0c0c;color:#f5f5f5;box-shadow:0 30px 80px rgba(0,0,0,.55);-webkit-font-smoothing:antialiased}
.hlw-close{position:absolute;top:18px;right:18px;display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;padding:0;border:1px solid #262626;border-radius:50%;background:#121212;color:#cfcfcf;font-size:18px;line-height:1;cursor:pointer}
.hlw-close:hover{border-color:#4a4a4a;color:#fff}
.hlw-title{margin:0 34px 10px 0;font-size:25px;font-weight:800;line-height:1.15;letter-spacing:-.04em;color:#fff}
.hlw-sub{margin:0 0 4px;color:#a6a6a6;font-size:12.5px;line-height:1.62;max-width:34em}
.hlw-section{margin:22px 0 10px;color:#8b8b8b;font:600 9px/1 'DM Mono','Courier New',monospace;letter-spacing:.14em;text-transform:uppercase}
.hlw-list{display:grid;gap:10px;margin:0;padding:0;list-style:none}
.hlw-item{display:flex;align-items:center;gap:14px;width:100%;padding:11px 13px;border:1px solid #262626;border-radius:14px;background:#0f0f0f;color:#f5f5f5;text-align:left;text-decoration:none;cursor:pointer;transition:border-color .15s,background .15s}
.hlw-item:hover{border-color:#4d4d4d;background:#161616}
.hlw-item:focus-visible{outline:2px solid #f5f5f5;outline-offset:2px}
.hlw-item:disabled{cursor:progress;opacity:.7}
.hlw-item.is-missing{color:#8d8d8d;background:#0b0b0b;border-color:#1c1c1c}
.hlw-item.is-missing:hover{border-color:#2f2f2f;background:#0f0f0f}
.hlw-item.is-static{cursor:default}
.hlw-item.is-static:hover{border-color:#1c1c1c;background:#0b0b0b}
.hlw-icon{flex:0 0 42px;width:42px;height:42px;overflow:hidden;border-radius:11px;background:#1a1a1a}
.hlw-icon img{display:block;width:100%;height:100%;object-fit:cover}
.hlw-text{min-width:0;flex:1}
.hlw-text strong{display:block;font-size:14px;font-weight:700;letter-spacing:-.01em;color:inherit}
.hlw-item.is-missing .hlw-text strong{color:#b9b9b9}
.hlw-text small{display:block;margin-top:3px;color:#9a9a9a;font-size:11px}
.hlw-item.is-missing .hlw-text small{color:#6f6f6f}
.hlw-chev{flex:0 0 auto;color:#8a8a8a;font-size:18px;line-height:1}
.hlw-note{margin:12px 0 0;padding:11px 13px;border:1px solid #2c2a22;border-radius:12px;background:#161510;color:#c9c2ae;font-size:11.5px;line-height:1.55}
.hlw-error{margin:14px 0 0;padding:11px 13px;border:1px solid #5a2a20;border-radius:12px;background:#1d100d;color:#ffb4a2;font-size:11.5px;line-height:1.55;overflow-wrap:anywhere}
.hlw-foot{margin:18px 0 0;color:#7f7f7f;font:400 10px/1.6 'DM Mono','Courier New',monospace}
@media (prefers-reduced-motion:reduce){.hlw-item{transition:none}}
`;

  function ensureStyles() {
    if (document.getElementById("hlw-styles")) return;
    const style = document.createElement("style");
    style.id = "hlw-styles";
    style.textContent = STYLES;
    document.head.appendChild(style);
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  }

  function formatError(error) {
    if (!error) return "Something went wrong.";
    const code = error.code != null ? error.code : (error.info && error.info.error && error.info.error.code);
    if (code === 4001 || code === "ACTION_REJECTED") return "Request rejected in your wallet.";
    if (code === 4900 || code === 4901) return "Your wallet is disconnected. Reconnect it and try again.";
    if (code === -32601) return "This wallet does not support automatic network switching. Add X Layer mainnet (chain ID 196) manually, then reload.";
    if (typeof error.shortMessage === "string" && error.shortMessage) return error.shortMessage;
    const inner = error.info && error.info.error && error.info.error.message;
    const message = inner || error.message || String(error);
    return code != null ? `${message} (code ${code})` : message;
  }

  function create(options) {
    const handlers = new Set();
    if (options && typeof options.onChange === "function") handlers.add(options.onChange);

    const announced = new Map(); // key -> { info, provider }
    let activeProvider = null;
    let activeEntry = null;
    let modalOpen = false;
    let modalEntries = [];
    let modalBusy = false;
    let modalError = "";
    let restoreAttempted = false;
    let lastFocus = null;

    const state = {
      status: "disconnected",
      address: null,
      chainId: null,
      wallet: null,
      error: null
    };

    function snapshotState() {
      return {
        status: state.status,
        address: state.address,
        chainId: state.chainId,
        chainNumber: core.chainIdToNumber(state.chainId),
        onXLayer: core.isXLayerChain(state.chainId),
        wallet: state.wallet ? { ...state.wallet } : null,
        error: state.error
      };
    }

    function emit() {
      const snap = snapshotState();
      for (const handler of handlers) {
        try { handler(snap); } catch (error) { console.error("Heirloom wallet listener failed", error); }
      }
    }

    function patch(next) {
      Object.assign(state, next);
      emit();
    }

    function walletMeta(entry) {
      return {
        name: entry.name,
        knownId: entry.knownId || null,
        rdns: entry.rdns || null,
        icon: iconFor(entry),
        source: entry.source
      };
    }

    // ---- Provider discovery ----
    function announcedList() {
      return [...announced.values()];
    }

    function injectedEntries() {
      const providers = [];
      const push = (p) => { if (p && typeof p.request === "function" && !providers.includes(p)) providers.push(p); };
      push(window.ethereum);
      if (window.phantom && window.phantom.ethereum) push(window.phantom.ethereum);
      if (window.okxwallet && window.okxwallet.ethereum) push(window.okxwallet.ethereum);
      const out = [];
      for (const provider of providers) {
        if (announcedList().some((item) => item.provider === provider)) continue;
        const knownId = core.detectLegacy({
          isRabby: Boolean(provider.isRabby),
          isSubWallet: Boolean(provider.isSubWallet),
          isOkxWallet: Boolean(provider.isOkxWallet || provider.isOKExWallet),
          isPhantom: Boolean(provider.isPhantom),
          isMetaMask: Boolean(provider.isMetaMask)
        });
        out.push({ knownId, provider });
      }
      return out;
    }

    function resolve() {
      return core.resolveWallets(announcedList(), injectedEntries());
    }

    function entryIcon(entry) {
      return iconFor(entry);
    }

    // ---- Persistence & silent reconnect ----
    function readSaved() {
      try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "null"); } catch { return null; }
    }

    function writeSaved(entry) {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ key: entry.key, rdns: entry.rdns || null, knownId: entry.knownId || null })); } catch { /* private mode */ }
    }

    function clearSaved() {
      try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
    }

    function tryRestore() {
      if (restoreAttempted || state.status !== "disconnected") return;
      const saved = readSaved();
      if (!saved) { restoreAttempted = true; return; }
      const { installed } = resolve();
      if (!installed.length) return; // wait for the first wallet to announce
      restoreAttempted = true;
      const match = installed.find((entry) => entry.key === saved.key)
        || (saved.knownId ? installed.find((entry) => entry.knownId === saved.knownId) : null);
      if (!match) return;
      Promise.resolve()
        .then(() => match.provider.request({ method: "eth_accounts" }))
        .then(async (accounts) => {
          if (!accounts || !accounts.length) return;
          const chainId = await match.provider.request({ method: "eth_chainId" });
          attachProvider(match);
          patch({ status: "connected", address: accounts[0], chainId, wallet: walletMeta(match), error: null });
        })
        .catch(() => { /* silent restore is best effort */ });
    }

    // ---- Provider events ----
    function handleAccountsChanged(accounts) {
      if (!accounts || !accounts.length) {
        detachProvider();
        clearSaved();
        patch({ status: "disconnected", address: null, chainId: null, wallet: null, error: null });
        return;
      }
      patch({ status: "connected", address: accounts[0] });
    }

    function handleChainChanged(chainId) {
      patch({ chainId });
    }

    function handleDisconnect() {
      detachProvider();
      patch({ status: "disconnected", address: null, chainId: null, wallet: null, error: null });
    }

    let attached = null;

    function attachProvider(entry) {
      detachProvider();
      attached = entry;
      activeProvider = entry.provider;
      activeEntry = entry;
      if (typeof activeProvider.on === "function") {
        activeProvider.on("accountsChanged", handleAccountsChanged);
        activeProvider.on("chainChanged", handleChainChanged);
        activeProvider.on("disconnect", handleDisconnect);
      }
    }

    function detachProvider() {
      if (attached && attached.provider && typeof attached.provider.removeListener === "function") {
        attached.provider.removeListener("accountsChanged", handleAccountsChanged);
        attached.provider.removeListener("chainChanged", handleChainChanged);
        attached.provider.removeListener("disconnect", handleDisconnect);
      }
      attached = null;
      activeProvider = null;
      activeEntry = null;
    }

    // ---- EIP-6963 ----
    function onAnnounce(event) {
      const detail = event && event.detail;
      if (!detail || !detail.info || !detail.provider) return;
      const key = detail.info.rdns || detail.info.uuid || detail.info.name;
      if (!key || announced.has(key)) return;
      announced.set(key, { info: detail.info, provider: detail.provider });
      if (modalOpen) renderModal();
      tryRestore();
    }

    window.addEventListener("eip6963:announceProvider", onAnnounce);
    try { window.dispatchEvent(new Event("eip6963:requestProvider")); } catch { /* very old browser */ }

    // ---- Modal ----
    function modalElement(id) {
      return document.getElementById(id);
    }

    function ensureModal() {
      if (modalElement("hlw-backdrop")) return;
      ensureStyles();
      const wrap = document.createElement("div");
      wrap.id = "hlw-backdrop";
      wrap.className = "hlw-backdrop";
      wrap.hidden = true;
      wrap.innerHTML = `
        <div class="hlw-modal" role="dialog" aria-modal="true" aria-labelledby="hlw-title">
          <button class="hlw-close" id="hlw-close" type="button" aria-label="Close wallet picker">&times;</button>
          <h2 class="hlw-title" id="hlw-title">Choose your wallet</h2>
          <p class="hlw-sub">Use a browser extension you already have. Every wallet installed in this browser is listed first.</p>
          <p class="hlw-note" id="hlw-empty-note" hidden>No browser wallet detected. Install one below in this browser, then reload this page.</p>
          <p class="hlw-section" id="hlw-installed-label">Installed in this browser</p>
          <ul class="hlw-list" id="hlw-installed"></ul>
          <p class="hlw-section">More wallets</p>
          <ul class="hlw-list" id="hlw-more"></ul>
          <p class="hlw-error" id="hlw-error" role="alert" hidden></p>
          <p class="hlw-foot">X Layer mainnet only &middot; X Layer is added and selected for you</p>
        </div>`;
      wrap.addEventListener("mousedown", (event) => {
        if (event.target === wrap) closeModal();
      });
      wrap.addEventListener("click", (event) => {
        const button = event.target.closest("[data-hlw-key]");
        if (button) selectEntry(button.dataset.hlwKey, button);
      });
      document.body.appendChild(wrap);
      modalElement("hlw-close").addEventListener("click", closeModal);
    }

    function installedRow(entry, index) {
      return `<li><button class="hlw-item" type="button" data-hlw-key="${escapeHtml(entry.key)}" data-hlw-index="${index}">
        <span class="hlw-icon"><img alt="" src="${escapeHtml(entryIcon(entry))}"></span>
        <span class="hlw-text"><strong>${escapeHtml(entry.name)}</strong><small>Detected in this browser</small></span>
        <span class="hlw-chev" aria-hidden="true">&rsaquo;</span>
      </button></li>`;
    }

    function missingRow(entry) {
      return `<li><a class="hlw-item is-missing" href="${escapeHtml(entry.installUrl)}" target="_blank" rel="noreferrer">
        <span class="hlw-icon"><img alt="" src="${escapeHtml(ICONS[entry.id] || ICONS.generic)}"></span>
        <span class="hlw-text"><strong>${escapeHtml(entry.name)}</strong><small>Not detected. Install to use it</small></span>
        <span class="hlw-chev" aria-hidden="true">&rsaquo;</span>
      </a></li>`;
    }

    function renderModal() {
      ensureModal();
      const { installed, missing } = resolve();
      modalEntries = installed;
      const emptyNote = modalElement("hlw-empty-note");
      const installedLabel = modalElement("hlw-installed-label");
      const installedList = modalElement("hlw-installed");
      const moreList = modalElement("hlw-more");
      emptyNote.hidden = installed.length > 0;
      installedLabel.hidden = installed.length === 0;
      installedList.innerHTML = installed.map((entry, index) => installedRow(entry, index)).join("");
      moreList.innerHTML = missing.map(missingRow).join("")
        + `<li><div class="hlw-item is-missing is-static" aria-disabled="true">
            <span class="hlw-icon"><img alt="" src="${escapeHtml(ICONS.walletconnect)}"></span>
            <span class="hlw-text"><strong>WalletConnect</strong><small>Not available in this build</small></span>
          </div></li>`;
      const errorBox = modalElement("hlw-error");
      errorBox.hidden = !modalError;
      errorBox.textContent = modalError || "";
    }

    function setModalError(message) {
      modalError = message || "";
      const errorBox = modalElement("hlw-error");
      if (errorBox) {
        errorBox.hidden = !modalError;
        errorBox.textContent = modalError;
      }
    }

    function onModalKeydown(event) {
      if (!modalOpen) return;
      if (event.key === "Escape") {
        event.preventDefault();
        closeModal();
        return;
      }
      if (event.key !== "Tab") return;
      const modal = document.querySelector(".hlw-modal");
      if (!modal) return;
      const focusable = [...modal.querySelectorAll("button, a[href], [tabindex]:not([tabindex='-1'])")]
        .filter((el) => !el.disabled && el.getClientRects().length);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    function openModal() {
      ensureModal();
      if (modalOpen) return;
      modalOpen = true;
      modalBusy = false;
      modalError = "";
      lastFocus = document.activeElement;
      renderModal();
      const wrap = modalElement("hlw-backdrop");
      wrap.hidden = false;
      const previousOverflow = document.body.style.overflow;
      wrap.dataset.previousOverflow = previousOverflow;
      document.body.style.overflow = "hidden";
      document.addEventListener("keydown", onModalKeydown, true);
      const first = wrap.querySelector("#hlw-installed .hlw-item") || wrap.querySelector("button, a[href]");
      if (first) first.focus();
    }

    function closeModal() {
      if (!modalOpen) return;
      modalOpen = false;
      modalBusy = false;
      const wrap = modalElement("hlw-backdrop");
      if (wrap) {
        wrap.hidden = true;
        document.body.style.overflow = wrap.dataset.previousOverflow || "";
      }
      document.removeEventListener("keydown", onModalKeydown, true);
      if (lastFocus && typeof lastFocus.focus === "function") lastFocus.focus();
      lastFocus = null;
    }

    async function selectEntry(key, button) {
      if (modalBusy) return;
      const entry = modalEntries.find((item) => item.key === key);
      if (!entry) return;
      modalBusy = true;
      setModalError("");
      const modal = document.querySelector(".hlw-modal");
      if (modal) {
        for (const el of modal.querySelectorAll(".hlw-item")) {
          if (el.tagName === "BUTTON") el.disabled = true;
        }
      }
      if (button) {
        const small = button.querySelector("small");
        if (small) small.textContent = "Connecting\u2026";
      }
      try {
        const accounts = await entry.provider.request({ method: "eth_requestAccounts" });
        if (!accounts || !accounts.length) throw new Error("The wallet did not return an account.");
        const chainId = await entry.provider.request({ method: "eth_chainId" });
        attachProvider(entry);
        writeSaved(entry);
        modalBusy = false;
        patch({ status: "connected", address: accounts[0], chainId, wallet: walletMeta(entry), error: null });
        closeModal();
      } catch (error) {
        modalBusy = false;
        modalError = formatError(error);
        renderModal();
        const retry = document.querySelector("#hlw-installed .hlw-item");
        if (retry) retry.focus();
      }
    }

    // ---- Public wallet operations ----
    async function ensureXLayer() {
      if (!activeProvider) throw new Error("Connect a wallet first.");
      let chainId = await activeProvider.request({ method: "eth_chainId" });
      if (core.isXLayerChain(chainId)) {
        if (core.chainIdToNumber(state.chainId) !== core.CHAIN.id) patch({ chainId });
        return chainId;
      }
      try {
        await activeProvider.request({ method: "wallet_switchEthereumChain", params: [{ chainId: core.CHAIN.hexId }] });
      } catch (error) {
        if (!core.isUnknownChainError(error)) throw error;
        await activeProvider.request({ method: "wallet_addEthereumChain", params: [core.CHAIN.addParams] });
      }
      chainId = await activeProvider.request({ method: "eth_chainId" });
      patch({ chainId });
      if (!core.isXLayerChain(chainId)) {
        throw new Error(`Your wallet is still on chain ID ${core.chainIdToNumber(chainId) ?? chainId}. Switch it to X Layer (chain ID 196) to continue.`);
      }
      return chainId;
    }

    function disconnect() {
      clearSaved();
      detachProvider();
      patch({ status: "disconnected", address: null, chainId: null, wallet: null, error: null });
    }

    function getBrowserProvider() {
      if (!activeProvider) throw new Error("Connect a wallet first.");
      if (!window.ethers || typeof window.ethers.BrowserProvider !== "function") {
        throw new Error("The local ethers library failed to load.");
      }
      return new window.ethers.BrowserProvider(activeProvider);
    }

    async function getSigner() {
      if (!activeProvider || state.status !== "connected") throw new Error("Connect a wallet first.");
      const browserProvider = getBrowserProvider();
      return browserProvider.getSigner(state.address);
    }

    // Late announcements and legacy-only wallets.
    window.setTimeout(tryRestore, 350);

    const controller = {
      openModal,
      closeModal,
      connect: openModal,
      disconnect,
      ensureXLayer,
      getBrowserProvider,
      getSigner,
      refresh: () => { if (modalOpen) renderModal(); tryRestore(); },
      get state() { return snapshotState(); },
      onChange(handler) {
        if (typeof handler !== "function") return () => {};
        handlers.add(handler);
        return () => handlers.delete(handler);
      },
      // Exposed for tests and debugging.
      _resolve: resolve,
      _isModalOpen: () => modalOpen
    };

    // Re-broadcast discovery if wallets announce late.
    try { window.dispatchEvent(new Event("eip6963:requestProvider")); } catch { /* ignore */ }
    emit();
    return controller;
  }

  window.HeirloomWallet = { create, formatError, ICONS };
})();
