# Hackathon Context

## Event framing

The research brief targets the **OKX X Layer x Pump.fun Post-Quantum Season**. The official page cited by the research is [Build X Series](https://web3.okx.com/xlayer/build-x-series). Event branding, rules, submission requirements, judging weights, deadlines, and integration requirements must be verified against current official sources before being relied on.

## Schedule claims

Research dated December 30, 2026 reported a submission deadline of **January 6, 2027 at 23:59 UTC** and winners on January 7. These were marked as secondary/unofficial reports, not verified event rules. Confirm them directly before planning a release.

## Project pitch

Heirloom is an immutable X Layer vault that combines:

- ML-DSA-65 owner authorization for check-ins, heir changes, and delayed withdrawals.
- SLH-DSA-SHA2-128s heir authorization for an inheritance claim after inactivity.
- A public challenge interval during which an owner check-in can cancel a started claim.

The accurate claim is **a hardened-mode vault prototype with post-quantum signatures**, not a fully quantum-safe financial system. Wallet transactions, X Layer infrastructure, bridges, and assets outside the vault remain classical components.

## Demo plan

Use clearly labeled short demo parameters that are not production defaults, for example 60 seconds of inactivity and a 20-second challenge interval:

1. Show an empty or tiny-value vault, the heir commitment, and countdown.
2. Submit an altered/invalid claim and show it rejected.
3. Submit a valid heir claim and show the challenge interval start.
4. Check in with the owner key and show the claim canceled.
5. Start a new claim and complete it after the challenge interval.

Rehearse with disposable keys and minimal test funds. Do not expose real key material on screen or in logs.

## Delivery priorities and cut lines

1. Keep hardened owner authorization and the heir claim path; they define the project's differentiator.
2. Prove real signatures against both X Layer precompiles before describing chain integration as complete.
3. Keep the demo to native assets and one heir.
4. Defer multiple heirs, stablecoins, a rich web UI, OKX Wallet upgrade flows, and unrelated Pump.fun features unless official judging requirements make them necessary.

## Risks to disclose to judges

- No verified evidence of X Layer user demand was found in the research.
- The MVP's Hardhat lifecycle tests use mock verifiers.
- Live precompile behavior and gas have to be checked using an X Layer RPC.
- No wallet-native SLH-DSA heir flow, production UI, or audited key-management UX exists yet.
- The vault is immutable and cannot recover lost PQ keys.
- Event integration requirements and all schedule claims should be rechecked before submission.

## References

- [X Layer Build X Series](https://web3.okx.com/xlayer/build-x-series)
- [X Layer SDK](https://github.com/okx/xlayer-sdk)
- [Pinned PQ JavaScript SDK](https://github.com/okx/xlayer-sdk/tree/82c58dda7632e152fcd47093e54093a62cacabfe/pqc/js)
- [X Layer testnet PQC documentation](https://web3.okx.com/onchainos/dev-docs/xlayer/testnetpqc)
