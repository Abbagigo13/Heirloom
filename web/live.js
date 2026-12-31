(() => {
  "use strict";

  const RPC_URL = "https://rpc.xlayer.tech";
  const EXPECTED_CHAIN_ID = 196n;
  const DEFAULT_VAULT = "0x35565436AFeF372f11e8f8ad9718038FD0d596aa";
  const EXPLORER_ADDRESS_URL = "https://web3.okx.com/explorer/xlayer/address";

  // Getter signatures and tuple field order mirror contracts/HeirloomVault.sol.
  const VAULT_ABI = [
    "function ownerKeyHash() view returns (bytes32)",
    "function heirKeyHash() view returns (bytes32)",
    "function inactivityPeriod() view returns (uint64)",
    "function challengePeriod() view returns (uint64)",
    "function lastCheckIn() view returns (uint64)",
    "function epoch() view returns (uint64)",
    "function activeClaim() view returns (bool active, uint64 startedAt, uint64 claimId, address payout, uint64 epoch)",
    "function pendingWithdrawal() view returns (bool active, uint64 scheduledAt, uint64 nonce, address to, uint256 amount)"
  ];

  const form = document.getElementById("vault-form");
  const input = document.getElementById("vault-address");
  const viewButton = document.getElementById("view-vault");
  const refreshButton = document.getElementById("refresh-vault");
  const status = document.getElementById("live-status");
  const errorBox = document.getElementById("live-error");
  const errorDetail = document.getElementById("live-error-detail");
  const dataBox = document.getElementById("live-data");

  let provider = null;
  let loadSequence = 0;

  function setText(id, value) {
    document.getElementById(id).textContent = value;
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
  }

  function formatError(error) {
    const parts = [
      error && error.shortMessage,
      error && error.info && error.info.error && error.info.error.message,
      error && error.message,
      error && error.code ? `code: ${error.code}` : null
    ].filter((part) => typeof part === "string" && part.length > 0);
    return [...new Set(parts)].join(" — ") || String(error);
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

  function renderSnapshot(snapshot) {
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
    } = snapshot;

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
      setText("withdrawal-execute-after", `${formatTimestamp(executeAfter)} · ${formatCountdown(executeAfter, block.timestamp)}`);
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
      setText("claimable-after", `${formatTimestamp(claimableAfter)} · ${formatCountdown(claimableAfter, block.timestamp)}`);
      setText("claim-epoch", activeClaim.epoch.toLocaleString("en-US"));
    } else {
      claimEmpty.hidden = false;
      claimDetails.hidden = true;
    }

    dataBox.hidden = false;
    status.textContent = `Loaded ${address} from X Layer block ${block.number.toLocaleString("en-US")}.`;
  }

  async function loadVault(rawAddress) {
    const sequence = ++loadSequence;
    clearError();
    dataBox.hidden = true;
    setLoading(true);
    status.textContent = "Loading live chain data…";

    try {
      if (!window.ethers) {
        throw new Error("The local ethers library failed to load.");
      }

      const address = normalizeAddress(rawAddress);
      if (!provider) provider = new window.ethers.JsonRpcProvider(RPC_URL);

      const chainId = BigInt(await provider.send("eth_chainId", []));
      if (chainId !== EXPECTED_CHAIN_ID) {
        throw new Error(`RPC reported chain ID ${chainId.toString()}; expected 196. No vault data was displayed.`);
      }

      const block = await provider.getBlock("latest");
      if (!block) throw new Error("The RPC did not return the latest block.");
      const blockTag = block.number;
      const code = await provider.getCode(address, blockTag);
      if (code === "0x") {
        throw new Error(`No contract code was found at ${address} on X Layer chain ID 196.`);
      }

      const contract = new window.ethers.Contract(address, VAULT_ABI, provider);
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
        provider.getBalance(address, blockTag),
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

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    loadVault(input.value);
  });

  refreshButton.addEventListener("click", () => {
    loadVault(input.value);
  });

  loadVault(input.value || DEFAULT_VAULT);
})();
