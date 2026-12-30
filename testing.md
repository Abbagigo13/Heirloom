# Testing

## Test layers

| Layer | Command | What it covers | What it does not prove |
|---|---|---|---|
| Solidity compile | `npm run build` | Solidity 0.8.28 compile and optimizer configuration | X Layer deployment compatibility |
| Contract unit tests | `npm test` | Deposits, claim lifecycle, mock signature acceptance/rejection, delayed withdrawals, cancellation, and replay checks | Real ML-DSA/SLH-DSA verification |
| SDK signature tests | `XLAYER_PQC_JS_DIR=/path/to/xlayer-sdk/pqc/js npm run test:pq` | Real local key generation, signing, altered-message rejection, digest binding, SDK calldata encoding, and key-file permissions | On-chain verification or precompile gas |
| Live precompile probe | `X_LAYER_RPC_URL=... XLAYER_PQC_JS_DIR=... node scripts/probe-precompiles.mjs` | Mainnet chain ID, block range, valid signature accepted, altered message rejected for both precompiles | Contract deployment, vault lifecycle, or full production readiness |
| Live contract rehearsal | `RUN_XLAYER_REHEARSAL=1 ... npm run test:live` | Deployed vault lifecycle with real ML-DSA/SLH-DSA signatures, transaction receipts, gas, and calldata evidence | Production readiness or security audit |

## Mock boundary

`contracts/MockPrecompile.sol` returns a configured valid or invalid word for any input. It deliberately does not implement either cryptographic algorithm. Contract unit tests are state-machine tests only. Never describe a mock-backed pass as a cryptographic verification or security audit.

## Live verification record

On December 30, 2026, the live probe was run against the public X Layer mainnet RPC `https://rpc.xlayer.tech` using Node `v24.16.0` and X Layer SDK commit `82c58dda7632e152fcd47093e54093a62cacabfe`.

| Evidence | Result |
|---|---|
| Chain ID | `196` |
| Block range | `79892695`–`79892709` |
| ML-DSA-65 | Valid signature accepted; altered message rejected |
| SLH-DSA-SHA2-128s | Valid signature accepted; altered message rejected |

This verifies direct precompile calls with real SDK-generated signatures. It does not verify a deployed `HeirloomVault`, measure contract gas, or replace a security audit.

## Covered contract behavior

- Deposit event and balance accounting.
- Claim start only after inactivity.
- Claim completion only after the challenge window.
- Owner check-in canceling an active claim and incrementing the epoch.
- Invalid mocked heir verification.
- Single-use owner nonces and claim IDs.
- Owner withdrawal delay, recipient/amount binding in the signed digest helper, signed cancellation, and heir-claim supersession.

## Additional tests required before release

- Verify owner signature rejection for wrong key, altered message, wrong chain, wrong vault, wrong epoch, and wrong operation.
- Verify heir signature rejection for wrong key, changed payout, wrong chain, wrong vault, wrong epoch, altered message, and malformed precompile output.
- Run the deployed-contract rehearsal to exercise exact `staticcall` calldata layouts through `HeirloomVault` on X Layer.
- Test boundary timestamps, claim/withdrawal race behavior, zero or insufficient balances, recipient transfer failures, and adversarial recipient contracts.
- Measure gas and calldata on the target network; exercise deployment, check-in, claim cancellation, and withdrawal from an end-to-end client.
- Add CI for compile and unit tests without exposing RPC secrets.

## Evidence and reporting

Record the SDK commit, compiler version, chain ID, block number, RPC endpoint identity (not its credentials), and probe result for live checks. A failed or empty precompile response is a failure requiring investigation, not a successful skip.
