# Testing

Current local status: 9 mock-backed contract tests and 3 real PQ signer tests passed. The contract tests do not prove live cryptographic verification.

## Test layers

| Layer | Command | What it covers | What it does not prove |
|---|---|---|---|
| Solidity compile | `npm run build` | Solidity 0.8.28 compile and optimizer configuration | X Layer deployment compatibility |
| Contract unit tests | `npm test` | Deposits, claim lifecycle, mock signature acceptance/rejection, delayed withdrawals, cancellation, and replay checks | Real ML-DSA/SLH-DSA verification |
| SDK signature tests | `npm run test:pq` | Real local key generation, signing, altered-message rejection, digest binding, SDK calldata encoding, and key-file permissions | On-chain verification or precompile gas |
| Live precompile probe | `node scripts/probe-precompiles.mjs` | Mainnet chain ID, block range, valid signature accepted, altered message rejected for both precompiles | Contract deployment, vault lifecycle, or full production readiness |
| Live contract rehearsal | `npm run rehearse:xlayer` | Deployed vault lifecycle with real ML-DSA/SLH-DSA signatures, transaction receipts, gas, and calldata evidence | Production readiness or security audit |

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

The precompile probe alone verifies direct calls with real SDK-generated signatures. It does not verify a deployed `HeirloomVault`, measure contract gas, or replace a security audit. The separate mainnet rehearsal below provides limited deployed-contract evidence.

## Mainnet rehearsal record

The limited mainnet rehearsal used vault `0x24015Cc5F16e4e913DE62b7023d07a986C4891C0` on X Layer chain ID `196`.

Covered on mainnet:

- Deploy
- Deposit
- Check-in
- Schedule a withdrawal
- Cancel that withdrawal
- Start an heir claim
- Cancel the claim by owner check-in
- Complete a second claim

Not run on mainnet:

- Execute a withdrawal
- Replace the heir
- Replace an active claim

The real verifiers also rejected one bad owner signature and one bad heir signature in read-only calls on the rehearsal vault.

| Rehearsal action | Gas used | Calldata bytes |
|---|---:|---:|
| Deploy | 1,648,679 | 8,190 |
| Deposit | — | 4 |
| Check-in | 232,460 | 5,444 |
| Schedule withdrawal | — | 5,508 |
| Cancel withdrawal | — | 5,444 |
| Start claim | 338,310 | 8,100 |
| Claim | 34,794 | 36 |

## Production deployment record

- Vault: `0x35565436AFeF372f11e8f8ad9718038FD0d596aa`
- Inactivity: 90 days
- Challenge: 30 days
- Balance when last checked: `0 OKB`
- Deploy transaction: `0x85ec91ffcdbe534ffb4a83e74af7c3d0a942355573427361a8310a339f002c43`
- Check-in transaction: `0x4f6623847c34e9e0766f1e27c5e45bd96659270e6e02c09726734a8f150df1c9`

The production vault has only been deployed and checked in. `claim.mjs` and the transaction commands in `owner.mjs` have not been used on mainnet.

## Covered contract behavior

- Deposit event and balance accounting.
- Claim start only after inactivity.
- Claim completion only after the challenge window.
- Owner check-in canceling an active claim and incrementing the epoch.
- Invalid mocked heir verification.
- Single-use owner nonces and claim IDs.
- Owner withdrawal delay, recipient/amount binding in the signed digest helper, signed cancellation, and heir-claim supersession.
- Replacement of an active claim whose payout address rejects payment.

## Additional tests required before release

- Verify owner signature rejection for wrong key, altered message, wrong chain, wrong vault, wrong epoch, and wrong operation.
- Verify heir signature rejection for wrong key, changed payout, wrong chain, wrong vault, wrong epoch, altered message, and malformed precompile output.
- Run mainnet coverage for withdrawal execution, heir replacement, and active-claim replacement.
- Test boundary timestamps, claim/withdrawal race behavior, zero or insufficient balances, recipient transfer failures, and adversarial recipient contracts.
- Measure gas for the remaining owner and claim actions; calldata byte counts for the seven recorded rehearsal actions are listed above.
- Add CI for compile and unit tests without exposing RPC secrets.

## Evidence and reporting

Record the SDK commit, compiler version, chain ID, block number, RPC endpoint identity (not its credentials), and probe result for live checks. A failed or empty precompile response is a failure requiring investigation, not a successful skip.
