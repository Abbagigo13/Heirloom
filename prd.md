# Heirloom Product Requirements

**Status:** Hardened vault contract, local PQ signer, operator scripts, web prototype, live precompile verification, limited mainnet rehearsal, and production deployment are implemented. Independent security review and broader mainnet coverage remain.

## Product summary

Heirloom is a self-custody inheritance vault for X Layer. An owner deposits native OKB, authorizes vault actions with an ML-DSA-65 key, and registers an heir by the hash of an SLH-DSA-SHA2-128s public key. If the owner does not check in for the configured inactivity period, the heir may start a claim. After a challenge period, anyone may complete the claim and send the vault balance to the payout address signed into the claim.

The recommended product is **hardened mode**. There is no ECDSA owner/admin path in the vault contract. This is not a claim that the entire system, chain, bridge, wallet, or assets outside the vault are quantum-safe.

## Problem and evidence

Self-custodied assets can become inaccessible when their owner loses key material or heirs cannot find or use a recovery plan. The research brief found no reliable evidence of demand for an on-chain inheritance product specifically among X Layer users. Treat adoption, competitor, and market-size claims as hypotheses until independently verified.

## Users

- **Owner:** holds the ML-DSA signing key, deposits assets, checks in, manages the heir, and schedules or cancels withdrawals.
- **Heir:** holds the SLH-DSA signing key and a payout address; may start a claim after owner inactivity.
- **Relayer:** submits already-authorized messages. A relayer has no vault authority merely by sending a transaction.

## MVP scope

- One immutable vault instance per owner.
- Native-asset deposits.
- One owner key commitment and one heir key commitment.
- ML-DSA-65 signatures for owner-authorized check-ins, heir replacement, withdrawals, and withdrawal cancellation.
- SLH-DSA-SHA2-128s signatures to start heir claims.
- Inactivity timer, claim challenge period, single-use owner nonces, single-use claim IDs, and epoch-based invalidation.
- Delayed owner withdrawals. The delay uses the configured challenge period; the recipient and amount are fixed when scheduled.
- Local signing utilities using the pinned X Layer SDK.

## Current behavior and acceptance criteria

1. A vault accepts native deposits and records deposit events.
2. A valid owner check-in updates the check-in time, increments the epoch, and cancels an active heir claim.
3. An heir claim cannot start before inactivity expires. Its signature binds chain ID, vault, claim ID, payout, and epoch.
4. An active claim cannot release funds before the challenge period expires. Completion pays the full remaining vault balance to the signed payout.
5. Owner withdrawals are scheduled, not immediate. They can be executed permissionlessly after the challenge period, but only to the signed recipient and for the signed amount.
6. The owner can cancel a pending withdrawal with a fresh ML-DSA signature. An eligible heir claim cancels a pending withdrawal.
7. Reused owner nonces and claim IDs are rejected.
8. Every precompile call must return exactly 32 bytes whose integer value is `1`; empty, malformed, false, or failed responses reject authorization.
9. A newly signed heir claim may replace an active claim. The old claim is cancelled and the challenge window restarts.

These are contract-level requirements. Hardhat unit tests use mock verifiers; they do not prove cryptographic or live X Layer behavior. Live precompile probes and the limited mainnet rehearsal provide separate evidence, not an independent audit.

## Out of scope for this MVP

- Live wallet/RPC integration, automated relayer, or keeper. The current web dashboard is a browser-only simulation.
- Stablecoin/ERC-20 support, multiple heirs, inheritance percentages, or legal identity features.
- Baseline mode with an ECDSA owner.
- Upgradeability, admin controls, pausing, or emergency recovery keys.
- Production-ready operational guarantees or any promise that a vault can survive chain, bridge, sequencer, or protocol failure.

## Risks and open questions

- Demand, legal treatment, and inheritance enforceability have not been established.
- Owners and heirs must safely create, store, back up, and use software-held PQ keys.
- An immutable vault has no recovery route for lost PQ keys or broken precompiles.
- The vault cannot protect assets before deposit or after withdrawal.
- X Layer precompiles, limited rehearsal gas, and calldata byte counts for the recorded rehearsal actions have been validated. Remaining owner/claim actions, operational behavior, and long-term exit guarantees still require further validation.
- The delay and claim lifecycle need independent contract review before real assets are used.
