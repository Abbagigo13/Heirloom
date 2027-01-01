# Hackathon Context

## Event framing

The project targets the **OKX X Layer × Pump.fun: Post-Quantum Ecosystem Hackathon** (branded
Post-Quantum Season). The official event page is [Build X Series](https://web3.okx.com/xlayer/build-x-series).
The facts below were read from that page on January 1, 2027.

| Item | What the official page says |
| --- | --- |
| Window | December 30, 2026 – January 6, 2027, 23:59 UTC |
| Prizes | 70,000 / 20,000 / 10,000 USDT, three winners |
| Judging | X Layer team; winners announced January 7, 2027 |
| Criteria | Commercialization; user and onchain activity; post-quantum integration; completeness and user experience |
| Required build | X Layer mainnet build with reproducible verification |
| Required description | Overview; team information; target users and business model; post-quantum use; transaction links and contract addresses |
| Eligibility | 18+, not a Restricted Person; only work completed during the event window is judged; existing projects must add substantial new work during the event |
| Demo video | Recommended, not stated as mandatory |

Not published on the page: judging weights, and any policy on multiple submissions. Those remain
unknown; do not assume either way.

## Submission checklist

| Required field | Where it is answered |
| --- | --- |
| Overview | [docs/submission.md](docs/submission.md), Overview |
| Team information | [docs/submission.md](docs/submission.md), Team information |
| Target users and business model | [docs/submission.md](docs/submission.md), Target users; Business model |
| Post-quantum use | [docs/submission.md](docs/submission.md), Post-quantum application |
| Transaction links and contract addresses | [docs/submission.md](docs/submission.md), Contract addresses and transaction links; [README.md](README.md) |
| Reproducible verification | [README.md](README.md), Verify in 60 seconds (`npm run verify`) |
| Live links | Live site <https://heirloom-swart.vercel.app>, X <https://x.com/0Xheirloom> |

## Project pitch

Heirloom is a deployed immutable X Layer vault that combines:

- ML-DSA-65 owner authorization for check-ins, heir changes, and delayed withdrawals.
- SLH-DSA-SHA2-128s heir authorization for an inheritance claim after inactivity.
- A public challenge interval during which an owner check-in can cancel a started claim.

The accurate claim is **a deployed hardened-mode vault with post-quantum signatures and a limited
mainnet rehearsal**, not an independently audited or fully quantum-safe financial system. The
simulation dashboard remains a browser-only simulation; the live vault page adds browser-wallet
deposits (plain OKB transfers into the vault), but check-in, withdrawal, and claims still need the
CLI and offline post-quantum keys. Wallet transactions, X Layer infrastructure, bridges, and assets
outside the vault remain classical components.

## Current deployed state

- Mainnet vault: `0x35565436AFeF372f11e8f8ad9718038FD0d596aa`
- Mainnet deploy transaction: `0x85ec91ffcdbe534ffb4a83e74af7c3d0a942355573427361a8310a339f002c43`
- Mainnet check-in transaction: `0x4f6623847c34e9e0766f1e27c5e45bd96659270e6e02c09726734a8f150df1c9`
- The mainnet vault has only been deployed and checked in. `claim.mjs` and the transaction commands
  in `owner.mjs` have not been used on mainnet.
- Rehearsal vault: `0x24015Cc5F16e4e913DE62b7023d07a986C4891C0`
- Mainnet rehearsal covered deploy, deposit, check-in, withdrawal scheduling and cancellation, claim
  start, claim cancellation by check-in, and second-claim completion. Transaction hashes and gas
  numbers are in [testing.md](testing.md).
- Mainnet rehearsal did not cover withdrawal execution, heir replacement, or active-claim
  replacement.
- One bad owner signature and one bad heir signature were rejected in read-only calls on the
  rehearsal vault.

The claim fix allows a newly signed heir claim to replace an active claim and restart the challenge
window. Side effect: anyone holding an unused heir claim signature can submit it until the owner
next checks in.

## Demo plan

Use clearly labeled short demo parameters that are not production defaults, for example 60 seconds
of inactivity and a 20-second challenge interval. Do not claim mainnet coverage for withdrawal
execution, heir replacement, or active-claim replacement until those actions are actually run:

1. Show an empty or tiny-value vault, the heir commitment, and countdown.
2. Submit an altered/invalid claim and show it rejected.
3. Submit a valid heir claim and show the challenge interval start.
4. Check in with the owner key and show the claim canceled.
5. Start a new claim and complete it after the challenge interval.

Rehearse with disposable keys and minimal test funds. Do not expose real key material on screen or
in logs. A timed shot list is in [docs/demo-script.md](docs/demo-script.md).

## What the official criteria reward, and where this project stands

- **Commercialization** — weak on evidence: there is no revenue, no customer and no LOI. The plan
  is in [docs/submission.md](docs/submission.md).
- **User and onchain activity** — thin: two deployed vaults and ten transactions, all by the
  builder.
- **Post-quantum integration** — strong: both X Layer mainnet precompiles are load-bearing, with a
  verified rehearsal and a live probe.
- **Completeness and UX** — mixed: the flow works end to end from the CLI; the live page reads the
  vault and accepts real OKB deposits from a browser wallet (OKX Wallet, Rabby, SubWallet, Phantom,
  MetaMask), but post-quantum actions still require CLI signing and the dashboard is a simulation.

## Delivery priorities and cut lines

1. Keep hardened owner authorization and the heir claim path; they define the project's
   differentiator.
2. Real signatures against both X Layer precompiles and the limited mainnet rehearsal are complete;
   keep the remaining coverage gaps explicit.
3. Keep the demo to native assets and one heir.
4. Defer multiple heirs, stablecoins, a rich web UI, OKX Wallet upgrade flows, and unrelated
   Pump.fun features unless official judging requirements make them necessary.

## Risks to disclose to judges

- No verified evidence of X Layer user demand was found in the research.
- The MVP's Hardhat lifecycle tests use mock verifiers.
- The contract has not received an independent security audit.
- The dashboard is still a browser-only simulation. The live page is live for reads and OKB
  deposits only; check-in, withdrawal, claim, and heir actions have no browser-wallet signing path.
- Withdrawal execution, heir replacement, and active-claim replacement have not been run on
  mainnet.
- No wallet-native SLH-DSA heir flow or audited key-management UX exists yet.
- The vault is immutable and cannot recover lost PQ keys.
- Judging weights and the multiple-submission policy are not published.

## References

- [X Layer Build X Series](https://web3.okx.com/xlayer/build-x-series)
- [X Layer SDK](https://github.com/okx/xlayer-sdk)
- [Pinned PQ JavaScript SDK](https://github.com/okx/xlayer-sdk/tree/82c58dda7632e152fcd47093e54093a62cacabfe/pqc/js)
- [X Layer testnet PQC documentation](https://web3.okx.com/onchainos/dev-docs/xlayer/testnetpqc)
