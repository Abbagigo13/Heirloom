# Heirloom research memo (December 31, 2026)

> Historical working notes from the research and design phase, kept for transparency.
> Parts of this memo are deliberately self-critical, and the "Current verdict" line below was written
> before the contract was deployed; it is kept as written rather than edited after the fact.
> For current status and evidence, start with [README](../README.md), [testing.md](../testing.md) and
> [security.md](../security.md). For the hackathon submission text see [submission.md](submission.md).

Heirloom — Post-Quantum Digital Asset Inheritance Vault
Status: hardened-mode vault, local PQ signer, operator scripts, mainnet rehearsal, and production deployment are implemented; independent security review remains.
Target event: OKX X Layer x Pump.fun Post-Quantum Season hackathon.
Document date: December 31, 2026.
Evidence labels used throughout
[Verified]: confirmed in a primary source or by an on-chain probe reported by a tracker.
[Reported]: stated by a secondary or unrated source; confirm before relying on it.
[Assumption]: a working assumption not yet validated.
[Judgment]: the research team's opinion, not a sourced fact.

## Project documentation (paths relative to the repo root)

- [Product requirements](../prd.md)
- [Landing page and lifecycle prototype](../web/README.md)
- [Setup](../setup.md)
- [Testing](../testing.md)
- [Security](../security.md)
- [Architecture](../architecture.md)
- [Integrations](../integration.md)
- [Coding-agent guidance](../agents.md)
- [Hackathon context](../hackathon.md)

## Current deployed state

### Mainnet vault

- Address: `0x35565436AFeF372f11e8f8ad9718038FD0d596aa`
- Network: X Layer mainnet, chain ID `196`
- Inactivity period: 90 days
- Challenge period: 30 days
- Balance when last checked: `0 OKB`
- Deploy transaction: `0x85ec91ffcdbe534ffb4a83e74af7c3d0a942355573427361a8310a339f002c43`
- Check-in transaction: `0x4f6623847c34e9e0766f1e27c5e45bd96659270e6e02c09726734a8f150df1c9`

The mainnet vault has only been deployed and checked in. `claim.mjs` and the transaction commands in `owner.mjs` have not been run against it on mainnet.

### Mainnet rehearsal

- Rehearsal vault: `0x24015Cc5F16e4e913DE62b7023d07a986C4891C0`
- Covered on mainnet: deploy, deposit, check-in, scheduling and cancelling a withdrawal, starting a claim, cancelling it by check-in, and completing a second claim.
- Not run on mainnet: executing a withdrawal, replacing the heir, and replacing an active claim.
- Rejection evidence: one bad owner signature and one bad heir signature were rejected by the real verifiers in read-only calls on the rehearsal vault.

| Rehearsal action | Gas used | Calldata bytes |
| --- | ---: | ---: |
| Deploy | 1,648,679 | 8,190 |
| Deposit | — | 4 |
| Check-in | 232,460 | 5,444 |
| Schedule withdrawal | — | 5,508 |
| Cancel withdrawal | — | 5,444 |
| Start claim | 338,310 | 8,100 |
| Claim | 34,794 | 36 |

### Claim replacement fix and side effect

A newly signed heir claim can replace an active claim. The old claim is cancelled and the challenge window restarts. This prevents an unpayable payout address from permanently locking the vault.

Side effect: anyone holding an unused heir claim signature can submit it and restart the challenge window until the owner next checks in. The owner's next check-in increments the epoch and invalidates signatures bound to the old epoch.

## 1. One-paragraph summary
Heirloom is a smart-contract vault on X Layer. An owner deposits assets, registers an heir, and sets an inactivity period. If the owner stops checking in, the heir can start a claim, wait through a challenge window, and release the assets by submitting a post-quantum signature (SLH-DSA-SHA2-128s) that X Layer's mainnet precompile verifies. In the recommended hybrid ("hardened mode"), the owner's check-ins and configuration changes use ML-DSA-65 signatures, so the vault has no ordinary ECDSA administrator.
Honest positioning [Judgment]: the baseline version is time-locked social recovery with a post-quantum heir claim. It is not a quantum-safe vault, because the owner's ECDSA wallet can still drain it. Only the hardened-mode hybrid removes ECDSA authority from the vault itself. Deposits and withdrawals still pass through ECDSA wallets, and the chain, sequencer and bridge remain classical.
Current verdict: option B, reposition substantially. Build it only as the hybrid, with honest claims. Total score 48/100 (see section 16).
2. The problem
2.1 What is real
[Reported] Chainalysis-derived estimates put 2.3M to 3.7M BTC beyond recovery. The same sources say this shows the scale of loss, not its cause.
[Reported] Most lost coins are lost keys, not deaths. The "67% of digital assets are never inherited" figure circulating online has no traceable source and must not be used.
[Reported] A "17% of holders have an inheritance plan" figure comes from a vendor glossary and is weak evidence.
Heirs cannot recover self-custodied assets if they do not know a backup exists or cannot access it.
2.2 What is NOT proven
No evidence that X Layer users specifically want an onchain inheritance vault.
No adoption numbers (users or assets) found for any competing product.
No survey comparing onchain inheritance against legal or custodial routes.
2.3 Target customer [Assumption]
A technically capable self-custody holder with meaningful assets who dislikes custodians and is comfortable with software-held keys. This is a narrow audience.
3. Existing alternatives
Where Heirloom would differ [Judgment]: a stateless hash-based heir credential with a 64-byte secret key that can be written on paper, and an owner path that removes ECDSA authority from the vault. No competitor was found offering post-quantum authorization of the claim. This is not yet evidence that anyone wants it.
4. Solution
4.1 Roles
Owner: deposits assets, checks in, can cancel claims, can replace the heir before a claim starts.
Heir: holds an SLH-DSA-SHA2-128s keypair; signs a claim after inactivity. A newly signed claim may replace an active claim and restart the challenge window.
Relayer (optional): anyone can submit a signed message, so the transaction sender holds no authority.
4.2 Modes
Baseline mode: owner uses an ordinary wallet for configuration and check-ins; the heir claim uses SLH-DSA. Quantum protection covers the heir path only.
Hardened mode (recommended): owner check-ins and configuration are authorized by ML-DSA-65 signatures. No ECDSA admin path exists in the vault.
4.3 Why two algorithms in hardened mode
ML-DSA-65: cheaper verification and used frequently (check-ins).
SLH-DSA-SHA2-128s: used once (the claim), tiny public and secret keys, stateless, hash-only assumptions.
5. Cryptography
5.1 Parameters
Mainnet rehearsal gas was measured for deployment, check-in, claim start, and claim completion. Calldata byte counts were recorded for deployment, deposit, check-in, withdrawal scheduling/cancellation, claim start, and claim completion.
5.2 Architecture comparison
Recommended hybrid [Judgment]: use A for claims. Add an owner-signed PQ commitment to the heir's key hash and vault parameters. Do not use a pure mandate (B), because it adds revocation problems without authenticating the heir.
5.3 Honest assessment of the PQ benefit
An unused ECDSA heir address already hides its public key, so a quantum attacker cannot target it before the claim. The PQ heir key alone adds little.
The real exposure is the owner's ECDSA wallet. If it is forged, an attacker can withdraw, reset check-ins or change the heir.
SLH-DSA hurts heir usability: no wallet supports it, and the OKX wallet SDK signs ML-DSA-65 messages only.
What SLH-DSA genuinely offers: stateless signing, a 64-byte secret that fits on paper, and long-horizon security that depends only on hashing.
Consider a dual-factor claim: the heir's SLH-DSA signature AND control of the payout address named in the signed message.
6. X Layer technical facts
6.1 Precompiles
Output: a 32-byte word, 0x...01 valid and 0x...00 invalid. An empty result usually means the precompile is not active on that node.
Both are pure FIPS verification with an empty context string.
The SLH-DSA message must be a fixed 32-byte digest, so hash the claim data yourself.
The field order differs between schemes. This is an easy source of bugs.
Contracts call them with staticcall, forwarding at least 30,000 gas.
6.2 Mainnet status
[Verified by release notes] xlayer-reth v0.0.8.2 announced activation on Mainnet at block 79,227,000.
[Reported by trackers] Calls at the announced block and through 79,227,010 still returned empty. Both mainnet RPCs returned true for valid signatures and false for altered ones at block 79,229,700. The first answering block was 79,229,500 (December 23, 2026, 04:02 UTC).
The project has run its own `eth_call` probe against both addresses. Both precompiles accepted locally valid signatures and rejected altered messages on X Layer mainnet.
6.3 What remains ECDSA
Ordinary transactions and wallet signing.
The chain, sequencer and bridge.
Funds before deposit and after withdrawal.
The ERC-4337 PQ account demo exists on testnet only; mainnet smart-account addresses are not published.
6.4 SDK
Repository: <https://github.com/okx/xlayer-sdk> (the PQC SDK sits in pqc/; the main README covers address conversion only).
The JS SDK offers key generation, hedged and deterministic signing, local verification, and calldata encoding.
[Reported] The packages are not published on npm or crates.io; vendor the code from a pinned commit.
[Reported] The wallet SDK needs Node 24.8+ or WebCrypto ML-DSA, and browser verification was blocked.
OKX Wallet one-click PQ upgrade was promised for the week after December 27, 2026 but had not shipped in public builds as of the reports. Do not depend on it.
7. System architecture
7.1 Components
Vault contract (one immutable instance per user). No admin, no upgrade, no pause.
Claim digest builder. Hashes the claim struct to 32 bytes, with domain separation.
Signature verifier library. Wraps the staticcall; accepts only a 32-byte result of 1.
Off-chain signer tool. Generates keys, signs check-ins and claims.
Relayer or keeper (optional). Submits signed messages; carries no authority.
Marketing site and browser-only dashboard simulation. The dashboard does not read chain state or submit transactions.
7.2 State the vault must track
Owner key hash (hardened mode) or owner address (baseline mode).
Heir key hash and payout rules.
Inactivity period and challenge period.
Last check-in time and epoch counter.
Active claim record (ID, start time, payout address).
Consumed claim IDs and nonces.
7.3 Claim message must bind
Chain ID, vault address, claim ID, payout address, epoch, and a purpose tag. This prevents replay across chains, vaults and epochs, and prevents front-runners redirecting the payout.
7.4 Rules that prevent ECDSA bypass
No owner-only withdrawal reachable without the PQ path in hardened mode.
No upgrade proxy and no admin.
Heir changes frozen during an active claim.
An heir may replace an active claim with a newly signed claim; the old claim is cancelled and the challenge window restarts.
Withdrawals by the owner subject to a delay in hardened mode.
8. Vault lifecycle
Suggested real-world defaults [Judgment]: inactivity 90 to 180 days, challenge window 30 days. Competitors use up to six months.
9. Threat model
10. Setup and deployment checklist
Confirm hackathon rules, deadline and any required integrations on the official page and Telegram.
Run an eth_call against both precompile addresses on X Layer mainnet (chain ID 196). Confirm a known-valid SLH-DSA signature returns 1 and an altered one returns 0.
Clone <https://github.com/okx/xlayer-sdk> and pin the commit containing pqc/js (82c58dda7632e152fcd47093e54093a62cacabfe was referenced in research).
Use Node 20.19+ for the pinned SDK (Node 24.8+ was reported as needed by the separate wallet SDK).
From the SDK checkout, run `npm ci --omit=dev` in `pqc/js` to install its pinned runtime dependencies.
The `scripts/pq-signer.mjs` CLI creates key files with mode 0600, builds canonical operation digests, and signs 32-byte digests. Set `XLAYER_PQC_JS_DIR` to the `pqc/js` directory of the pinned SDK checkout before running it. The CLI refuses any SDK commit other than the pinned revision.
Example: `mkdir -p .heirloom-keys`, then `XLAYER_PQC_JS_DIR=/path/to/xlayer-sdk/pqc/js node scripts/pq-signer.mjs generate ml-dsa .heirloom-keys/owner.json`. Use `digest check-in <chain-id> <vault> <epoch> <nonce>` to build the signed digest and `sign ml-dsa .heirloom-keys/owner.json <digest>` to sign it. SLH-DSA uses the same commands with `slh-dsa`.
Run `npm test` for mock-backed contract tests and `XLAYER_PQC_JS_DIR=/path/to/xlayer-sdk/pqc/js npm run test:pq` for real local signature generation, verification, and calldata encoding.
The Hardhat local node uses mocked precompiles; run `XLAYER_PQC_JS_DIR=/path/to/xlayer-sdk/pqc/js X_LAYER_RPC_URL=<mainnet-rpc> node scripts/probe-precompiles.mjs` to verify both real precompiles accept valid signatures and reject altered messages before deployment.
Fund a deployer wallet with OKB for gas on mainnet.
Decide the demo asset (native OKB or a stablecoin). Verify the token address from official sources; do not guess it.
11. Implementation plan
Deadline reported as January 6, 2027, 23:59 UTC; winners January 7 [Reported]. These schedule claims remain unverified against an official rules or deadline page.
Cut scope in this order if time is short: hardened mode, multiple heirs, the web page.
12. Integration
X Layer precompiles: core dependency.
Official PQ SDK: off-chain keygen, signing and calldata encoding.
OKX Wallet: optional stretch goal only. The PQ upgrade and any identity SBT were not shipped when researched; judging reportedly rewards using them, but depending on them is a delivery risk.
Pump.fun: no integration requirement found. The event is billed as co-hosted.
Stablecoins (USDG/USDC): possible deposit assets; issuers can freeze, which the vault cannot prevent.
13. Security
Immutable, per-user vault; no admin, proxy or pause.
Domain separation on every signed message, since the precompile uses an empty context.
Single-use claim IDs and an epoch counter.
Treat any precompile response other than a 32-byte value of 1 as failure, including empty output.
Hedged signing is the default in the SDK; deterministic signing is available.
Store key hashes, not full 1,952-byte ML-DSA keys; supply the key at call time.
Owner withdrawals are scheduled for the challenge period; recipient and amount are fixed, the owner can cancel with a fresh ML-DSA signature, and an eligible heir claim cancels an unexecuted withdrawal.
Software-held PQ keys are weaker than hardware-backed signers. I found no hardware-wallet support for these schemes on X Layer.
Known gaps: owner ECDSA path in baseline mode, funds at ECDSA addresses before and after the vault, classical chain and bridge.
The ML-DSA Rust library was reported as unaudited, and I found no audit of the precompile itself.
Live precompile probes and a mainnet vault rehearsal have been completed. Mock-backed Hardhat tests, the live probe, and the rehearsal are not an independent security audit.
14. Testing status

Completed:

- Nine mock-backed contract tests, including replacement of an active claim whose payout address rejects payment.
- Three real local PQ signer tests.
- Live precompile probes for ML-DSA-65 and SLH-DSA-SHA2-128s.
- Mainnet rehearsal covering deploy, deposit, check-in, withdrawal scheduling/cancellation, claim start, claim cancellation by check-in, and second-claim completion.
- Read-only mainnet rejection of one bad owner signature and one bad heir signature.
- Gas measurement for deploy, check-in, claim start, and claim completion, plus calldata byte counts for all seven recorded rehearsal actions.

Still required:

- Mainnet execution of a withdrawal.
- Mainnet heir replacement.
- Mainnet replacement of an active claim.
- Independent smart-contract security review.
- Broader negative, boundary, race, and adversarial-recipient testing.

15. Demo (45 seconds)
The completed mainnet rehearsal used short demo parameters. A future live demo should continue to use clearly labelled parameters that are not production defaults.
(0-8s) Show the vault with a small deposit, the heir key hash and the countdown.
(8-15s) Submit a forged claim; it is rejected.
(15-25s) Heir submits a valid SLH-DSA claim; the challenge window starts.
(25-32s) Owner cancels with a check-in; the claim is voided and the epoch increments.
(32-45s) Let a second claim run to completion and show funds released to the heir.
16. Evaluation
Comparison across the research rounds (my scoring): Heirloom 48, PQUpgrade 46 (fallback), Exposure Checker 48 (earlier estimate), PQKit 50. Heirloom was recommended mainly for its consumer-friendly demo and narrative, not for demand evidence.
17. Risks and open questions
No evidence of demand for onchain inheritance on X Layer.
PQ necessity is arguable; ECDSA heir addresses are already safe until used.
Heir usability: claim signing requires software; no wallet support.
A decades-long vault depends on one L2 surviving; exit guarantees not verified.
Hackathon rules, judging weights and deadline are from one unofficial source.
OKX Wallet PQ features and any SBT may not ship in time.
The SDK packages are unpublished and its ML-DSA library is reported unaudited.
Evidence still needed before committing
Interviews with a few self-custody holders about willingness to use it.
A legal sanity check on inheritance claims.
Confirmation of the official hackathon rules.
Independent audit and mainnet coverage for withdrawal execution, heir replacement, and active-claim replacement.
18. Sources
Official X Layer hackathon page: <https://web3.okx.com/xlayer/build-x-series>
X Layer SDK: <https://github.com/okx/xlayer-sdk>
PQC JS SDK (pinned commit): <https://github.com/okx/xlayer-sdk/tree/82c58dda7632e152fcd47093e54093a62cacabfe/pqc/js>
xlayer-reth releases: <https://github.com/okx/xlayer-reth/releases>
xlayer-reth v0.0.8.2: <https://github.com/okx/xlayer-reth/releases/tag/v0.0.8.2>
X Layer testnet PQC docs (testnet): <https://web3.okx.com/onchainos/dev-docs/xlayer/testnetpqc>
PQ Tracker, X Layer: <https://pqtracker.xyz/chains/x-layer/>
Post-quantum migration tracker: <https://rya-sge.github.io/post-quantum-migration/chains.html>
DefiLlama quantum readiness, X Layer: <https://defillama.com/quantum-readiness/x-layer>
Hackathon report (secondary): <https://www.quantumcrypto.dev/news/2026-12-30-okx-xlayer-pq-hackathon-wallet-sdk-browser-gaps/>
SDK issue on mainnet smart-account addresses:   okx/xlayer-sdk#2
Casa and inheritance comparison: <https://www.spark.money/tools/bitcoin-inheritance-planning-tool-comparison>
Inheritance services overview: <https://blog.web3wagmi.com/best-crypto-inheritance-services>
Candide social recovery module: <https://docs.candide.dev/wallet/plugins/recovery-module-reference/>
Key recovery survey (SoK): <https://arxiv.org/html/2608.07104>
Critique of inheritance statistics: <https://www.dglegacy.com/the-digital-asset-inheritance-crisis-separating-fact-from-fiction/>
19. Glossary
ML-DSA-65: NIST FIPS 204 lattice signature scheme (formerly Dilithium).
SLH-DSA-SHA2-128s: NIST FIPS 205 hash-based signature scheme (formerly SPHINCS+), small variant.
Precompile: a function built into the chain that contracts can call cheaply.
Epoch: a counter that increments on each check-in so older claims become invalid.
Challenge period: the window after a claim starts in which the owner can cancel.
