# Hackathon Context

## Event framing

The research brief targets the **OKX X Layer x Pump.fun Post-Quantum Season**. The official event landing page cited by the research is [Build X Series](https://web3.okx.com/xlayer/build-x-series). No official rules or deadline page has been cited for the schedule below. Event branding, rules, submission requirements, judging weights, deadlines, and integration requirements remain unverified until checked against current official sources.

## Schedule claims

Research dated December 30, 2026 reported a submission deadline of **January 6, 2027 at 23:59 UTC** and winners on January 7. These are secondary/unofficial reports, not verified event rules. Do not present them as official unless an official rules or deadline page is cited.

## Project pitch

Heirloom is a deployed immutable X Layer vault that combines:

- ML-DSA-65 owner authorization for check-ins, heir changes, and delayed withdrawals.
- SLH-DSA-SHA2-128s heir authorization for an inheritance claim after inactivity.
- A public challenge interval during which an owner check-in can cancel a started claim.

The accurate claim is **a deployed hardened-mode vault with post-quantum signatures and a limited mainnet rehearsal**, not an independently audited or fully quantum-safe financial system. The web dashboard remains a simulation. Wallet transactions, X Layer infrastructure, bridges, and assets outside the vault remain classical components.

## Current deployed state

- Production vault: `0x35565436AFeF372f11e8f8ad9718038FD0d596aa`
- Production deploy transaction: `0x85ec91ffcdbe534ffb4a83e74af7c3d0a942355573427361a8310a339f002c43`
- Production check-in transaction: `0x4f6623847c34e9e0766f1e27c5e45bd96659270e6e02c09726734a8f150df1c9`
- The production vault has only been deployed and checked in. `claim.mjs` and the transaction commands in `owner.mjs` have not been used on mainnet.
- Rehearsal vault: `0x24015Cc5F16e4e913DE62b7023d07a986C4891C0`
- Mainnet rehearsal covered deploy, deposit, check-in, withdrawal scheduling and cancellation, claim start, claim cancellation by check-in, and second-claim completion.
- Mainnet rehearsal did not cover withdrawal execution, heir replacement, or active-claim replacement.
- One bad owner signature and one bad heir signature were rejected in read-only calls on the rehearsal vault.

The claim fix allows a newly signed heir claim to replace an active claim and restart the challenge window. Side effect: anyone holding an unused heir claim signature can submit it until the owner next checks in.

## Demo plan

Use clearly labeled short demo parameters that are not production defaults, for example 60 seconds of inactivity and a 20-second challenge interval. Do not claim mainnet coverage for withdrawal execution, heir replacement, or active-claim replacement until those actions are actually run:

1. Show an empty or tiny-value vault, the heir commitment, and countdown.
2. Submit an altered/invalid claim and show it rejected.
3. Submit a valid heir claim and show the challenge interval start.
4. Check in with the owner key and show the claim canceled.
5. Start a new claim and complete it after the challenge interval.

Rehearse with disposable keys and minimal test funds. Do not expose real key material on screen or in logs.

## Delivery priorities and cut lines

1. Keep hardened owner authorization and the heir claim path; they define the project's differentiator.
2. Real signatures against both X Layer precompiles and the limited mainnet rehearsal are complete; keep the remaining coverage gaps explicit.
3. Keep the demo to native assets and one heir.
4. Defer multiple heirs, stablecoins, a rich web UI, OKX Wallet upgrade flows, and unrelated Pump.fun features unless official judging requirements make them necessary.

## Risks to disclose to judges

- No verified evidence of X Layer user demand was found in the research.
- The MVP's Hardhat lifecycle tests use mock verifiers.
- The contract has not received an independent security audit.
- The dashboard is still a browser-only simulation with no wallet or RPC integration.
- Withdrawal execution, heir replacement, and active-claim replacement have not been run on mainnet.
- No wallet-native SLH-DSA heir flow or audited key-management UX exists yet.
- The vault is immutable and cannot recover lost PQ keys.
- Event integration requirements and all schedule claims should be rechecked before submission.

## References

- [X Layer Build X Series](https://web3.okx.com/xlayer/build-x-series)
- [X Layer SDK](https://github.com/okx/xlayer-sdk)
- [Pinned PQ JavaScript SDK](https://github.com/okx/xlayer-sdk/tree/82c58dda7632e152fcd47093e54093a62cacabfe/pqc/js)
- [X Layer testnet PQC documentation](https://web3.okx.com/onchainos/dev-docs/xlayer/testnetpqc)
