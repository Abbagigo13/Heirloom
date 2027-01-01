(() => {
  "use strict";

  const RPC_URL = "https://rpc.xlayer.tech";
  const EXPECTED_CHAIN_ID = 196n;
  const DEFAULT_VAULT = "0x35565436AFeF372f11e8f8ad9718038FD0d596aa";
  const EXPLORER_BASE = "https://web3.okx.com/explorer/xlayer";
  const EXPLORER_ADDRESS_URL = `${EXPLORER_BASE}/address`;
  const EXPLORER_TX_URL = `${EXPLORER_BASE}/tx`;

  // Fixed mainnet transactions of the default vault (see README and testing.md).
  const DEPLOY_TX = "0x85ec91ffcdbe534ffb4a83e74af7c3d0a942355573427361a8310a339f002c43";
  const CHECKIN_TX = "0x4f6623847c34e9e0766f1e27c5e45bd96659270e6e02c09726734a8f150df1c9";

  // The public X Layer RPC rejects eth_getLogs ranges wider than 100 blocks.
  const LOG_CHUNK = 100;
  const DEPOSIT_SCAN_BLOCKS = 1800;
  const LOCAL_DEPOSITS_KEY = "heirloom.live.deposits.v1";

  // Getter signatures and tuple field order mirror contracts/HeirloomVault.sol.
  const VAULT_READ_ABI = [
    "function ownerKeyHash() view returns (bytes32)",
    "function heirKeyHash() view returns (bytes32)",
    "function inactivityPeriod() view returns (uint64)",
    "function challengePeriod() view returns (uint64)",
    "function lastCheckIn() view returns (uint64)",
    "function epoch() view returns (uint64)",
    "function activeClaim() view returns (bool active, uint64 startedAt, uint64 claimId, address payout, uint64 epoch)",
    "function pendingWithdrawal() view returns (bool active, uint64 scheduledAt, uint64 nonce, address to, uint256 amount)"
  ];
  const VAULT_WRITE_ABI = ["function deposit() payable"];
  const VAULT_EVENTS_ABI = [
    "event Deposited(address indexed from, uint256 amount)",
    "event CheckedIn(address indexed relayer, uint64 epoch)"
  ];

  const form = document.getElementById("vault-form");
  const input = document.getElementById("vault-address");
  const viewButton = document.getElementById("view-vault");
  const refreshButton = document.getElementById("refresh-vault");
  const status = document.getElementById("live-status");
  const errorBox = document.getElementById("live-error");
  const errorDetail = document.getElementById("live-error-detail");
  const dataBox = document.getElementById("live-data");

  const connectButton = document.getElementById("connect-wallet");
  const walletDisconnected = document.getElementById("wallet-disconnected");
  const walletConnected = document.getElementById("wallet-connected");
  const walletIcon = document.getElementById("wallet-icon");
  const walletName = document.getElementById("wallet-name");
  const walletNetwork = document.getElementById("wallet-network");
  const walletAddress = document.getElementById("wallet-address");
  const walletBalance = document.getElementById("wallet-balance");
  const switchNetwork = document.getElementById("switch-network");
  const disconnectButton = document.getElementById("disconnect-wallet");
  const depositForm = document.getElementById("deposit-form");
  const amountInput = document.getElementById("deposit-amount");
  const depositButton = document.getElementById("deposit-button");
  const depositTarget = document.getElementById("deposit-target");
  const walletStatus = document.getElementById("wallet-status");
  const txTrack = document.getElementById("tx-track");
  const txState = document.getElementById("tx-state");
  const txLink = document.getElementById("tx-link");
  const txEmpty = document.getElementById("tx-empty");
  const txList = document.getElementById("tx-list");
  const txNote = document.getElementById("tx-note");

  let provider = null;
  let snapshot = null;
  let loadSequence = 0;
  let activitySequence = 0;
  let depositBusy = false;
  let balanceRequest = 0;
  let walletState = { status: "disconnected", address: null, chainId: null, chainNumber: null, onXLayer: false, wallet: null, error: null };

  function getProvider() {
    if (!provider) provider = new window.ethers.JsonRpcProvider(RPC_URL);
    return provider;
  }

  function setText(id, value) {
    document.getElementById(id).textContent = value;
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  }

  function shortAddress(value) {
    return value && value.length > 14 ? `${value.slice(0, 6)}\u2026${value.slice(-4)}` : (value || "\u2014");
  }

  function shortHash(value) {
    return value && value.length > 18 ? `${value.slice(0, 10)}\u2026${value.slice(-6)}` : (value || "\u2014");
  }

  function formatOkb(wei) {
    const text = window.ethers.formatEther(wei);
    const [whole, fraction = ""] = text.split(".");
    const trimmed = fraction.replace(/0+$/, "").slice(0, 6);
    const grouped = Number(whole).toLocaleString("en-US", { maximumFractionDigits: 0 });
    return trimmed ? `${grouped}.${trimmed}` : grouped;
  }

  function setLoading(isLoading) {
    viewButton.disabled = isLoading;
    refreshButton.disabled = isLoading;
    input.readOnly = isLoading;
    dataBox.setAttribute("aria-busy", isLoading ? "true" : "false");
  }

  function clearError() {
    errorBox.hidden = true;
    errorDetail.textContent = "";
  }

  function showError(error) {
    dataBox.hidden = true;
    errorBox.hidden = false;
    errorDetail.textContent = formatError(error);
    status.textContent = "No live vault data is being shown.";
    snapshot = null;
    updateDepositControls();
  }

  function formatError(error) {
    const parts = [
      error && error.shortMessage,
      error && error.info && error.info.error && error.info.error.message,
      error && error.message,
      error && error.code ? `code: ${error.code}` : null
    ].filter((part) => typeof part === "string" && part.length > 0);
    return [...new Set(parts)].join(" \u2014 ") || String(error);
  }

  function formatTimestamp(value) {
    const seconds = Number(value);
    if (!Number.isFinite(seconds) || seconds <= 0) return "Never";
    return `${new Date(seconds * 1000).toISOString().replace("T", " ").replace(".000Z", " UTC")}`;
  }

  function formatDuration(value) {
    const seconds = Number(value);
    if (!Number.isFinite(seconds) || seconds <= 0) return "0 seconds";
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const remainder = seconds % 60;
    const parts = [];
    if (days) parts.push(`${days} day${days === 1 ? "" : "s"}`);
    if (hours) parts.push(`${hours} hour${hours === 1 ? "" : "s"}`);
    if (minutes) parts.push(`${minutes} minute${minutes === 1 ? "" : "s"}`);
    if (!days && !hours && !minutes) parts.push(`${remainder} second${remainder === 1 ? "" : "s"}`);
    return parts.join(" ");
  }

  function formatCountdown(target, blockTimestamp) {
    const remaining = Number(target) - Number(blockTimestamp);
    if (remaining <= 0) return "Available as of this block";
    return `In ${formatDuration(remaining)} at this block`;
  }

  function normalizeAddress(value) {
    const trimmed = value.trim();
    if (!window.ethers || !window.ethers.isAddress(trimmed)) {
      throw new Error("Enter a valid EVM vault address.");
    }
    return window.ethers.getAddress(trimmed);
  }

  // ---- Vault snapshot ----

  function renderSnapshot(next) {
    const {
      address,
      block,
      balance,
      heirKeyHash,
      inactivityPeriod,
      challengePeriod,
      lastCheckIn,
      epoch,
      activeClaim,
      pendingWithdrawal
    } = next;

    snapshot = next;
    setText("vault-balance", window.ethers.formatEther(balance));
    setText("vault-balance-unit", "OKB");
    setText("vault-block", block.number.toLocaleString("en-US"));
    setText("vault-block-time", formatTimestamp(block.timestamp));

    const claimStart = lastCheckIn + inactivityPeriod;
    setText("claim-start", formatTimestamp(claimStart));
    setText("claim-start-status", formatCountdown(claimStart, block.timestamp));
    setText("challenge-period", formatDuration(challengePeriod));
    setText("challenge-seconds", `${challengePeriod.toLocaleString("en-US")} seconds`);

    const addressLink = document.getElementById("vault-address-link");
    addressLink.href = `${EXPLORER_ADDRESS_URL}/${address}`;
    addressLink.textContent = address;
    setText("heir-key-hash", heirKeyHash);
    setText("last-check-in", formatTimestamp(lastCheckIn));
    setText("vault-epoch", epoch.toLocaleString("en-US"));

    const withdrawalEmpty = document.getElementById("withdrawal-empty");
    const withdrawalDetails = document.getElementById("withdrawal-details");
    if (pendingWithdrawal.active) {
      withdrawalEmpty.hidden = true;
      withdrawalDetails.hidden = false;
      setText("withdrawal-to", pendingWithdrawal.to);
      setText("withdrawal-amount", `${window.ethers.formatEther(pendingWithdrawal.amount)} OKB`);
      setText("withdrawal-scheduled", formatTimestamp(pendingWithdrawal.scheduledAt));
      const executeAfter = pendingWithdrawal.scheduledAt + challengePeriod;
      setText("withdrawal-execute-after", `${formatTimestamp(executeAfter)} \u00b7 ${formatCountdown(executeAfter, block.timestamp)}`);
      setText("withdrawal-nonce", pendingWithdrawal.nonce.toLocaleString("en-US"));
    } else {
      withdrawalEmpty.hidden = false;
      withdrawalDetails.hidden = true;
    }

    const claimEmpty = document.getElementById("claim-empty");
    const claimDetails = document.getElementById("claim-details");
    if (activeClaim.active) {
      claimEmpty.hidden = true;
      claimDetails.hidden = false;
      setText("claim-payout", activeClaim.payout);
      setText("claim-id", activeClaim.claimId.toLocaleString("en-US"));
      setText("claim-started", formatTimestamp(activeClaim.startedAt));
      const claimableAfter = activeClaim.startedAt + challengePeriod;
      setText("claimable-after", `${formatTimestamp(claimableAfter)} \u00b7 ${formatCountdown(claimableAfter, block.timestamp)}`);
      setText("claim-epoch", activeClaim.epoch.toLocaleString("en-US"));
    } else {
      claimEmpty.hidden = false;
      claimDetails.hidden = true;
    }

    dataBox.hidden = false;
    status.textContent = `Loaded ${address} from X Layer block ${block.number.toLocaleString("en-US")}.`;
    updateDepositControls();
    refreshActivity(address, block.number);
  }

  async function loadVault(rawAddress) {
    const sequence = ++loadSequence;
    clearError();
    dataBox.hidden = true;
    setLoading(true);
    status.textContent = "Loading live chain data\u2026";

    try {
      if (!window.ethers) {
        throw new Error("The local ethers library failed to load.");
      }

      const address = normalizeAddress(rawAddress);
      const jsonProvider = getProvider();

      const chainId = BigInt(await jsonProvider.send("eth_chainId", []));
      if (chainId !== EXPECTED_CHAIN_ID) {
        throw new Error(`RPC reported chain ID ${chainId.toString()}; expected 196. No vault data was displayed.`);
      }

      const block = await jsonProvider.getBlock("latest");
      if (!block) throw new Error("The RPC did not return the latest block.");
      const blockTag = block.number;
      const code = await jsonProvider.getCode(address, blockTag);
      if (code === "0x") {
        throw new Error(`No contract code was found at ${address} on X Layer chain ID 196.`);
      }

      const contract = new window.ethers.Contract(address, VAULT_READ_ABI, jsonProvider);
      const [
        balance,
        heirKeyHash,
        inactivityPeriod,
        challengePeriod,
        lastCheckIn,
        epoch,
        activeClaim,
        pendingWithdrawal
      ] = await Promise.all([
        jsonProvider.getBalance(address, blockTag),
        contract.heirKeyHash({ blockTag }),
        contract.inactivityPeriod({ blockTag }),
        contract.challengePeriod({ blockTag }),
        contract.lastCheckIn({ blockTag }),
        contract.epoch({ blockTag }),
        contract.activeClaim({ blockTag }),
        contract.pendingWithdrawal({ blockTag })
      ]);

      if (sequence !== loadSequence) return;
      renderSnapshot({
        address,
        block,
        balance,
        heirKeyHash,
        inactivityPeriod,
        challengePeriod,
        lastCheckIn,
        epoch,
        activeClaim,
        pendingWithdrawal
      });
    } catch (error) {
      if (sequence !== loadSequence) return;
      showError(error);
    } finally {
      if (sequence === loadSequence) setLoading(false);
    }
  }

  // ---- Live transaction feed ----

  async function runPool(items, limit, worker) {
    let next = 0;
    const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const index = next++;
        await worker(items[index], index);
      }
    });
    await Promise.all(runners);
  }

  async function withRetry(fn, attempts, delayMs) {
    let lastError;
    for (let attempt = 0; attempt < attempts; attempt++) {
      try {
        return await fn();
      } catch (error) {
        lastError = error;
        if (attempt < attempts - 1) await new Promise((resolve) => setTimeout(resolve, delayMs * (attempt + 1)));
      }
    }
    throw lastError;
  }

  function readLocalDeposits() {
    try {
      const parsed = JSON.parse(localStorage.getItem(LOCAL_DEPOSITS_KEY) || "[]");
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((item) => item && typeof item.hash === "string" && typeof item.address === "string");
    } catch {
      return [];
    }
  }

  function saveLocalDeposits(deposits) {
    try {
      localStorage.setItem(LOCAL_DEPOSITS_KEY, JSON.stringify(deposits.slice(0, 50)));
    } catch { /* storage can be unavailable in private contexts */ }
  }

  function rememberDeposit(entry) {
    const list = readLocalDeposits().filter((item) => item.hash !== entry.hash);
    list.unshift(entry);
    saveLocalDeposits(list);
  }

  async function scanDeposits(address, latestBlock) {
    const iface = new window.ethers.Interface(VAULT_EVENTS_ABI);
    const topic = iface.getEvent("Deposited").topicHash;
    const jsonProvider = getProvider();
    const from = Math.max(0, latestBlock - DEPOSIT_SCAN_BLOCKS + 1);
    const ranges = [];
    for (let start = from; start <= latestBlock; start += LOG_CHUNK) {
      ranges.push([start, Math.min(start + LOG_CHUNK - 1, latestBlock)]);
    }
    const logs = [];
    let failedChunks = 0;
    await runPool(ranges, 2, async ([a, b]) => {
      try {
        const chunk = await withRetry(
          () => jsonProvider.send("eth_getLogs", [{
            address,
            topics: [topic],
            fromBlock: `0x${a.toString(16)}`,
            toBlock: `0x${b.toString(16)}`
          }]),
          3,
          450
        );
        for (const log of chunk || []) logs.push(log);
      } catch {
        failedChunks++;
      }
    });
    const deposits = [];
    for (const log of logs) {
      if (!log || log.removed) continue;
      try {
        const parsed = iface.parseLog({ topics: log.topics, data: log.data });
        if (!parsed || parsed.name !== "Deposited") continue;
        deposits.push({
          address,
          hash: log.transactionHash,
          from: parsed.args[0],
          amountWei: parsed.args[1].toString(),
          blockNumber: parseInt(log.blockNumber, 16)
        });
      } catch { /* ignore malformed log */ }
    }
    return { deposits, failedChunks, scannedBlocks: latestBlock - from + 1 };
  }

  async function refreshActivity(address, latestBlock) {
    const sequence = ++activitySequence;
    txEmpty.hidden = false;
    txEmpty.textContent = "Scanning recent chain history\u2026";
    txList.hidden = true;
    txNote.textContent = "";

    try {
      const jsonProvider = getProvider();
      const entries = [];
      const isDefaultVault = address === window.ethers.getAddress(DEFAULT_VAULT);

      if (isDefaultVault) {
        const known = [
          { hash: DEPLOY_TX, kind: "Vault deployed" },
          { hash: CHECKIN_TX, kind: "Owner check-in" }
        ];
        for (const item of known) {
          try {
            const [tx, receipt] = await Promise.all([
              jsonProvider.getTransaction(item.hash),
              jsonProvider.getTransactionReceipt(item.hash)
            ]);
            if (tx && receipt && receipt.status === 1) {
              entries.push({ kind: item.kind, hash: item.hash, from: tx.from, amountWei: null, blockNumber: receipt.blockNumber });
            }
          } catch { /* skip a fixed record if the RPC refuses it */ }
        }
      }

      let scan = { deposits: [], failedChunks: 0, scannedBlocks: 0 };
      try {
        scan = await scanDeposits(address, latestBlock);
      } catch {
        scan.failedChunks = -1;
      }
      if (sequence !== activitySequence) return;

      const merged = new Map();
      for (const item of readLocalDeposits()) {
        if (item.address !== address) continue;
        if (item.blockNumber <= latestBlock - DEPOSIT_SCAN_BLOCKS) merged.set(item.hash, item);
      }
      for (const item of scan.deposits) merged.set(item.hash, item);
      const deposits = [...merged.values()].sort((a, b) => b.blockNumber - a.blockNumber);
      if (scan.deposits.length) {
        const stored = new Map(readLocalDeposits().map((item) => [item.hash, item]));
        for (const item of scan.deposits) stored.set(item.hash, item);
        saveLocalDeposits([...stored.values()].sort((a, b) => b.blockNumber - a.blockNumber));
      }

      for (const item of deposits) entries.push({ kind: "Deposit", ...item });
      entries.sort((a, b) => b.blockNumber - a.blockNumber);
      renderActivity(entries, scan, isDefaultVault);
    } catch (error) {
      if (sequence !== activitySequence) return;
      txEmpty.hidden = false;
      txEmpty.textContent = "Live transactions could not be loaded right now.";
      txList.hidden = true;
      txNote.textContent = formatError(error);
    }
  }

  function renderActivity(entries, scan, isDefaultVault) {
    if (!entries.length) {
      txEmpty.hidden = false;
      txEmpty.textContent = "No deposits or known transactions found for this vault in the scanned window.";
      txList.hidden = true;
    } else {
      txEmpty.hidden = true;
      txList.hidden = false;
      txList.innerHTML = entries.map((entry) => {
        let detail;
        if (entry.kind === "Deposit") {
          detail = `${formatOkb(BigInt(entry.amountWei))} OKB from ${shortAddress(entry.from)}`;
        } else if (entry.kind === "Vault deployed") {
          detail = `contract created by ${shortAddress(entry.from)}`;
        } else {
          detail = `epoch advanced \u00b7 relayer ${shortAddress(entry.from)}`;
        }
        return `<div class="tx-row" role="row">
          <span class="tag tag-live" role="cell">Live</span>
          <span class="tx-kind" role="cell">${escapeHtml(entry.kind)}</span>
          <span class="tx-detail" role="cell">${escapeHtml(detail)}</span>
          <span class="tx-block" role="cell">block ${entry.blockNumber.toLocaleString("en-US")}</span>
          <a href="${EXPLORER_TX_URL}/${entry.hash}" target="_blank" rel="noreferrer" title="${entry.hash}" role="cell">${shortHash(entry.hash)} \u2197</a>
        </div>`;
      }).join("");
    }

    const parts = [`Live \u00b7 X Layer mainnet. Deposits are read from the last ${DEPOSIT_SCAN_BLOCKS.toLocaleString("en-US")} blocks (about 30 minutes at 1-second blocks) plus deposits this browser has already seen; the public RPC rejects log queries wider than ${LOG_CHUNK} blocks.`];
    if (isDefaultVault) parts.push("Deploy and check-in are the fixed mainnet transactions of this vault.");
    if (scan.failedChunks > 0) parts.push(`${scan.failedChunks} block ranges could not be scanned (RPC rate limit); some deposits may be missing from this list.`);
    if (scan.failedChunks < 0) parts.push("The deposit scan failed; only deposits this browser has seen are listed.");
    txNote.textContent = parts.join(" ");
  }

  // ---- Wallet UI ----

  function setWalletStatus(message, isError) {
    walletStatus.textContent = message;
    walletStatus.classList.toggle("is-error", Boolean(isError));
  }

  function updateDepositControls() {
    const connected = walletState.status === "connected";
    const onXLayer = connected && walletState.onXLayer;
    const target = snapshot && snapshot.address;
    depositButton.disabled = !(connected && onXLayer && target) || depositBusy;
    amountInput.disabled = depositBusy;
    let hint;
    if (!target) hint = "Deposit target: waiting for the vault snapshot.";
    else if (!connected) hint = `Deposit target: ${target} \u00b7 connect a wallet to enable deposits.`;
    else if (!onXLayer) hint = `Deposit target: ${target} \u00b7 switch your wallet to X Layer (chain ID 196) to enable deposits.`;
    else hint = `Deposit target: ${target} \u00b7 live deposit of native OKB via deposit().`;
    depositTarget.textContent = hint;
  }

  async function refreshWalletBalance() {
    const request = ++balanceRequest;
    if (walletState.status !== "connected" || !walletState.onXLayer || !walletState.address) {
      walletBalance.textContent = "\u2014";
      return;
    }
    walletBalance.textContent = "Loading\u2026";
    try {
      const balance = await getProvider().getBalance(walletState.address);
      if (request !== balanceRequest) return;
      walletBalance.textContent = `${formatOkb(balance)} OKB`;
    } catch {
      if (request !== balanceRequest) return;
      walletBalance.textContent = "Unavailable";
    }
  }

  function renderWallet(next) {
    walletState = next;
    const active = next.status === "connected" || next.status === "connecting";
    walletDisconnected.hidden = active;
    walletConnected.hidden = !active;

    if (active) {
      if (next.wallet) {
        walletName.textContent = next.wallet.name;
        walletIcon.src = next.wallet.icon || "";
        walletIcon.alt = `${next.wallet.name} icon`;
      }
      walletAddress.textContent = next.address ? shortAddress(next.address) : "Connecting\u2026";
      walletAddress.title = next.address || "";
      if (next.status === "connecting") {
        walletNetwork.textContent = "Waiting for your wallet\u2026";
        walletBalance.textContent = "\u2014";
        switchNetwork.hidden = true;
        setWalletStatus("Waiting for your wallet\u2026", false);
      } else if (!next.onXLayer) {
        walletNetwork.textContent = `Wrong network \u00b7 chain ID ${next.chainNumber ?? "unknown"}`;
        walletBalance.textContent = "\u2014";
        switchNetwork.hidden = false;
        setWalletStatus(`Your wallet is on chain ID ${next.chainNumber ?? "unknown"}. Switch to X Layer (chain ID 196) to deposit.`, true);
      } else {
        walletNetwork.textContent = "X Layer mainnet \u00b7 chain ID 196";
        switchNetwork.hidden = true;
        setWalletStatus("Connected to X Layer mainnet. Deposits are live transactions.", false);
        refreshWalletBalance();
      }
    } else {
      walletBalance.textContent = "\u2014";
      setWalletStatus(next.error || "Not connected. Reads work without a wallet; deposits need one.", false);
    }
    updateDepositControls();
  }

  // ---- Live deposit ----

  function showTxTrack(hash, stateText) {
    txTrack.hidden = false;
    txState.textContent = stateText;
    txLink.href = `${EXPLORER_TX_URL}/${hash}`;
    txLink.textContent = `${shortHash(hash)} \u2197`;
    txLink.title = hash;
  }

  async function handleDeposit(event) {
    event.preventDefault();
    if (depositBusy) return;
    const target = snapshot && snapshot.address;
    if (!target) {
      setWalletStatus("Load a vault before depositing.", true);
      return;
    }
    if (walletState.status !== "connected") {
      connectToWallet();
      return;
    }

    const rawAmount = amountInput.value.trim();
    let amountWei;
    try {
      if (!rawAmount) throw new Error("empty");
      amountWei = window.ethers.parseEther(rawAmount);
    } catch {
      setWalletStatus("Enter a valid OKB amount, for example 0.001.", true);
      amountInput.focus();
      return;
    }
    if (amountWei <= 0n) {
      setWalletStatus("Enter an amount greater than 0 OKB.", true);
      return;
    }

    depositBusy = true;
    updateDepositControls();
    let submittedHash = null;
    try {
      setWalletStatus("Checking that your wallet is on X Layer mainnet\u2026", false);
      await wallet.ensureXLayer();

      const balance = await getProvider().getBalance(walletState.address);
      if (amountWei >= balance) {
        throw new Error(`Your wallet holds ${formatOkb(balance)} OKB on X Layer; the deposit plus gas must be lower than that.`);
      }

      const signer = await wallet.getSigner();
      const vaultContract = new window.ethers.Contract(target, VAULT_WRITE_ABI, signer);
      setWalletStatus("Waiting for your wallet to sign the live deposit transaction\u2026", false);
      const tx = await vaultContract.deposit({ value: amountWei });
      submittedHash = tx.hash;
      showTxTrack(tx.hash, "Submitted \u00b7 waiting for confirmation");
      setWalletStatus("Live transaction submitted. Waiting for X Layer to confirm it\u2026", false);

      const receipt = await tx.wait();
      if (!receipt || receipt.status !== 1) {
        throw new Error("The deposit transaction was included but reverted on-chain.");
      }
      showTxTrack(tx.hash, `Confirmed in block ${receipt.blockNumber.toLocaleString("en-US")}`);
      setWalletStatus(`Confirmed live: ${rawAmount} OKB deposited to ${shortAddress(target)} in block ${receipt.blockNumber.toLocaleString("en-US")}.`, false);
      rememberDeposit({
        address: target,
        hash: tx.hash,
        from: walletState.address,
        amountWei: amountWei.toString(),
        blockNumber: receipt.blockNumber
      });
      amountInput.value = "";
      await loadVault(input.value || target);
    } catch (error) {
      const message = window.HeirloomWallet ? window.HeirloomWallet.formatError(error) : formatError(error);
      if (submittedHash) {
        showTxTrack(submittedHash, "Submitted \u00b7 confirmation status unknown");
        setWalletStatus(`The deposit transaction was submitted, but confirmation did not complete cleanly: ${message}`, true);
      } else {
        setWalletStatus(message, true);
      }
    } finally {
      depositBusy = false;
      updateDepositControls();
    }
  }

  // ---- Wiring ----

  let wallet = null;

  function connectToWallet() {
    if (wallet) wallet.openModal();
  }

  if (window.HeirloomWallet) {
    wallet = window.HeirloomWallet.create({ onChange: renderWallet });
    connectButton.addEventListener("click", () => wallet.openModal());
    disconnectButton.addEventListener("click", () => {
      wallet.disconnect();
      setWalletStatus("Disconnected. Reads still work; deposits need a wallet.", false);
    });
    switchNetwork.addEventListener("click", async () => {
      try {
        await wallet.ensureXLayer();
      } catch (error) {
        setWalletStatus(window.HeirloomWallet.formatError(error), true);
      }
    });
  } else {
    connectButton.disabled = true;
    depositButton.disabled = true;
    setWalletStatus("The wallet module failed to load. Reload the page to try again.", true);
  }

  depositForm.addEventListener("submit", handleDeposit);

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    loadVault(input.value);
  });

  refreshButton.addEventListener("click", () => {
    loadVault(input.value);
  });

  updateDepositControls();
  loadVault(input.value || DEFAULT_VAULT);
})();
