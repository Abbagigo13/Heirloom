# Testing

Current status: 18 mock-backed contract tests, 3 real PQ signer tests, 12 wallet-helper unit tests,
and 71 read-only on-chain checks (72 with the live precompile probe) pass. A 20-check headless
browser run of the live wallet flow passed against a mock EIP-6963 provider (see below). The contract tests do not prove live
cryptographic verification; the probe and the mainnet rehearsal do.

## Test layers

| Layer | Command | What it covers | What it does not prove |
|---|---|---|---|
| Solidity compile | `npm run build` | Solidity 0.8.28 compile and optimizer configuration | X Layer deployment compatibility |
| Contract unit tests | `npm test` | Deposits, claim lifecycle, mock signature acceptance/rejection, delayed withdrawals, cancellation, replay checks, and negative paths (wrong owner key, malformed lengths, early claim, wrong claim ID, over-withdrawal, frozen heir changes, zero amounts) | Real ML-DSA/SLH-DSA verification |
| SDK signature tests | `npm run test:pq` | Real local key generation, signing, altered-message rejection, digest binding, SDK calldata encoding, and key-file permissions | On-chain verification or precompile gas |
| Mainnet verifier | `npm run verify` | Chain ID, both vaults' code and parameters, deploy receipt, decoded ML-DSA-65 and SLH-DSA public keys in mainnet calldata, eight rehearsal transactions, payout amount | A security audit; does not submit transactions |
| Live precompile probe | `npm run verify` with `XLAYER_PQC_JS_DIR` set (or `node scripts/probe-precompiles.mjs`) | Mainnet chain ID, valid signature accepted, altered message rejected for both precompiles | Contract deployment, vault lifecycle, or full production readiness |
| Live contract rehearsal | `npm run test:live` | Deployed vault lifecycle with real ML-DSA/SLH-DSA signatures, transaction receipts, gas, and calldata evidence | Production readiness or security audit |
| Web wallet helpers | `npm run test:web` | `web/wallet-core.js`: installed-wallet ordering, EIP-6963 and legacy deduplication, legacy provider priority, chain ID parsing, unknown-chain detection | Browser rendering, wallet extensions, or real transactions |

## Mock boundary

`contracts/MockPrecompile.sol` returns a configured valid or invalid word for any input. It
deliberately does not implement either cryptographic algorithm. Contract unit tests are state-machine
tests only. Never describe a mock-backed pass as a cryptographic verification or security audit.

## Live verification record

On December 30, 2026, the live probe was run against `https://rpc.xlayer.tech` using Node
`v24.16.0` and X Layer SDK commit `82c58dda7632e152fcd47093e54093a62cacabfe`.

| Evidence | Result |
|---|---|
| Chain ID | `196` |
| Block range | `79892695`–`79892709` |
| ML-DSA-65 | Valid signature accepted; altered message rejected |
| SLH-DSA-SHA2-128s | Valid signature accepted; altered message rejected |

On January 1, 2027, the same probe was run again as the last step of `npm run verify` (Node
`v20.20.2`, same SDK commit): both schemes accepted a valid and rejected an altered signature at
blocks `80029219`–`80029223`.

## Read-only mainnet verifier

`npm run verify` ran clean against `https://rpc.xlayer.tech` on January 1, 2027 (blocks
`80029204`–`80029210`): **71/71 checks passed**, and **72/72** when the live probe was included. It
checked, among other things:

- mainnet vault code is 7,117 bytes; `ownerKeyHash`, `heirKeyHash`, 7,776,000 s inactivity and
  2,592,000 s challenge period match the published values;
- deploy transaction `0x85ec91ff…` created the vault address in its receipt;
- the mainnet check-in transaction carries a 1,952-byte ML-DSA-65 public key and a 3,309-byte
  signature, `keccak256(publicKey) == ownerKeyHash`, and emitted `CheckedIn(epoch=2)`;
- the rehearsal claim transactions carry a 32-byte SLH-DSA public key and a 7,856-byte signature,
  `keccak256(publicKey) == heirKeyHash`, and the completed claim paid out the full `1e12` wei
  deposit, leaving the rehearsal vault at 0.

## Mainnet rehearsal record

The limited mainnet rehearsal used vault `0x24015Cc5F16e4e913DE62b7023d07a986C4891C0` on X Layer
chain ID `196`, with 60-second inactivity and 20-second challenge periods.

| Rehearsal action | Transaction | Block | Gas used | Calldata bytes |
|---|---|---|---:|---:|
| Deploy | `0xf6797401cf9b834910567655173ab47ffb6793d8059af6b2b8ece30e16abf407` | 79,940,716 | 1,648,679 | 8,190 |
| Deposit 0.000001 OKB | `0xe2dae78e27a8fcff0fcc8dcdf49140c205a1b45f3d0076dfc4634372a3910a1a` | 79,940,726 | 22,709 | 4 |
| Check-in (ML-DSA-65) | `0xbd5572143071668be5fac4e741b388803ab8f472ff762711751f5973e1b0d005` | 79,940,732 | 232,460 | 5,444 |
| Schedule withdrawal (ML-DSA-65) | `0xd88da1db974e520a7d982e26991ffb47aac3dbcdf7383421f018573e33f92614` | 79,940,739 | 233,340 | 5,508 |
| Cancel withdrawal (ML-DSA-65) | `0x930ee7754359bdce2fa96797140ab87b37390fa48b1a4ebf9fc7f5f47874967d` | 79,940,751 | 232,640 | 5,444 |
| Start claim 1 (SLH-DSA) | `0x50c6362b1bb5865695e6946ff684ee0000d04b8136d8d539e898fd78e1e61254` | 79,940,824 | 338,310 | 8,100 |
| Check-in cancels claim 1 (ML-DSA-65) | `0x678cb787901f7906cb4c8fdf4b9079220c01736fb75307c0d0c467a3b5e64577` | 79,940,830 | 232,790 | 5,444 |
| Start claim 2 (SLH-DSA) | `0xe8cea7dd261b9f554191dda14a13a7da35ea4beabf920e7b1a990e491bf7df61` | 79,940,905 | 338,640 | 8,100 |
| Claim 2 pays the heir (relayer only) | `0x4b12410c3016c3af84be1bb86c23e6999c492b7b31b0a225d8a196d83af41250` | 79,940,934 | 34,794 | 36 |

The real verifiers also rejected one bad owner signature and one bad heir signature in read-only
calls on the rehearsal vault.

## Mainnet deployment record

- Vault: `0x35565436AFeF372f11e8f8ad9718038FD0d596aa`
- Inactivity: 90 days; challenge: 30 days
- Balance when last checked: `0 OKB`
- Deploy transaction: `0x85ec91ffcdbe534ffb4a83e74af7c3d0a942355573427361a8310a339f002c43` (block 79,941,436, gas 1,648,703)
- Check-in transaction: `0x4f6623847c34e9e0766f1e27c5e45bd96659270e6e02c09726734a8f150df1c9` (block 79,941,595, gas 232,760, epoch 2)

The mainnet vault has only been deployed and checked in. `claim.mjs` and the transaction commands
in `owner.mjs` have not been used on mainnet.

## Covered contract behavior

- Deposit event and balance accounting.
- Claim start only after inactivity.
- Claim completion only after the challenge window.
- Owner check-in canceling an active claim and incrementing the epoch.
- Invalid mocked owner and heir verification (wrong owner key, wrong heir key, malformed lengths,
  precompile returning false).
- Single-use owner nonces and claim IDs; wrong claim ID rejected.
- Owner withdrawal delay, signed cancellation, balance check, and heir-claim supersession.
- Heir changes frozen while a claim is active.
- Replacement of an active claim whose payout address rejects payment.

## Live wallet page (browser checks)

`web/live.html` was exercised on January 1, 2027 with headless Chromium (Playwright) against a
local static server. The test harness injected mock EIP-6963 wallets and a mock EIP-1193 provider,
so no real transaction was sent and no key was involved. All 20 checks passed:

- mainnet reads (no wallet): the default vault loaded from `https://rpc.xlayer.tech`, the activity
  list showed the deploy transaction (block 79,941,436) and the check-in transaction
  (block 79,941,595), each tagged `Live`;
- wallet picker: installed wallets listed first in catalog order (OKX Wallet, Rabby Wallet,
  SubWallet, Phantom), MetaMask listed under "Not detected. Install to use it", WalletConnect
  shown as not available, footer naming X Layer mainnet;
- connect: wallet name, address `0xf9b1…9f7d`, network `X Layer mainnet · chain ID 196`, and the
  live OKB balance read from the public RPC;
- deposit: `eth_sendTransaction` went to the vault `0x3556…96aa` with value `0x38d7ea4c68000`
  (0.001 OKB) and calldata `0xd0e30db0` (`deposit()`); the mocked receipt produced
  "Confirmed in block …", an explorer link to the transaction hash, and the merged activity list
  picked up the local deposit;
- reconnect: a reload silently restored the saved wallet choice; disconnecting cleared it;
- wrong network: a wallet on chain ID 1 was flagged, deposit stayed disabled, and the switch
  button called `wallet_switchEthereumChain` with `0xc4` before enabling deposits;
- rejection: a `4001` refusal kept the picker open with "Request rejected in your wallet.";
  Escape closed it;
- empty state: with no wallet installed, the picker explained how to install one and listed all
  six catalog entries.

Public RPC limits observed while building the feed: `rpc.xlayer.tech` rejects `eth_getLogs` ranges
wider than 100 blocks and returns `-32016 over rate limit` under heavier parallel load. The page
therefore scans the last 1,800 blocks in 100-block chunks with two workers and retries, and says
so in the activity footnote if chunks fail. `npm run test:web` covers the pure discovery logic;
the browser run is a local verification, not part of `npm test`.

## Remaining test gaps

- Digest domain binding (wrong chain, vault, epoch, or operation) is covered in the SDK signer
  tests for check-in and claim messages, but not yet for every owner action in the contract.
- Mainnet coverage for withdrawal execution, heir replacement, and active-claim replacement.
- Boundary timestamps, claim/withdrawal race behavior, and adversarial recipient contracts beyond
  the reverting-address case.
- An independent security review.

## Evidence and reporting

Record the SDK commit, compiler version, chain ID, block number, RPC endpoint identity (not its
credentials), and probe result for live checks. A failed or empty precompile response is a failure
requiring investigation, not a successful skip.
