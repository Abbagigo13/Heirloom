# Security

## Status

This repository contains an experimental MVP, not an audited or production-ready custody system. Hardhat unit tests use mocked verifiers. Local SDK tests verify real signatures in JavaScript, and both precompiles were probed live on X Layer mainnet on December 30, 2026. Deployed-contract behavior remains unverified. Do not deposit valuable assets.

## Trust boundaries and protected assets

- Native assets held by each vault.
- Owner and heir signing keys, including backups.
- Signed operation digests, public keys, signatures, and relayed transactions.
- X Layer's chain, precompiles, RPC providers, sequencer, and bridge.

The vault removes an ECDSA administrator path from its own contract logic. It does not make the deployer wallet, transaction transport, chain, bridge, RPC provider, or assets outside the vault post-quantum secure.

## Authorization invariants

- Owner actions require an ML-DSA-65 public key whose Keccak-256 hash matches the immutable owner commitment and a valid signature over a domain-separated digest.
- Heir claims require a 32-byte SLH-DSA-SHA2-128s public key whose hash matches the registered heir commitment and a valid signature.
- Digests bind the operation purpose, chain ID, vault address, and operation-specific parameters. Claims bind claim ID, payout, and epoch; withdrawals bind nonce, recipient, and amount.
- Owner nonces and claim IDs are single-use.
- Precompile output is accepted only when the call succeeds and returns exactly 32 bytes with value `1`. Empty output, malformed output, or any other value rejects the operation.
- Claim and withdrawal transfers clear their active state before the external value transfer; transfer failure reverts the entire operation.
- There is no proxy, upgrade authority, pause, or alternate ECDSA withdrawal function.

## Lifecycle protections

- An heir claim cannot start before the inactivity period has elapsed.
- The owner can cancel an active claim by completing a valid check-in; the check-in increments the epoch.
- A claim cannot complete before the challenge period elapses.
- Owner withdrawals are scheduled for the challenge period. Recipient and amount cannot be changed after scheduling. The owner can cancel with a fresh signed operation.
- An eligible heir claim cancels an unexecuted owner withdrawal.
- Heir replacement is blocked while a claim is active.

## Key management

- The signer uses the OKX/X Layer PQ SDK pinned to commit `82c58dda7632e152fcd47093e54093a62cacabfe`.
- Hedged signing is used by the SDK's default `sign` function.
- Generated local key files are written with owner-only permissions and are not encrypted. Store them on a protected device and maintain a separately secured recovery backup.
- Never commit, paste into issues, or log secret keys, seeds, or signatures containing sensitive data. Use ephemeral test keys only in tests.
- JavaScript cannot guarantee that secret bytes are erased from process memory. The CLI clears mutable key buffers when finished, but that is only best-effort memory hygiene.

## Known limitations and risks

- Loss, theft, or compromise of either PQ key can permanently strand or endanger funds; the contract has no recovery/admin override.
- The owner key commitment is immutable. There is no owner-key rotation procedure.
- The SLH-DSA heir key authorizes a payout address embedded in the signed claim; there is no separate proof that the heir controls that address.
- A claim pays the full vault balance. A scheduled owner withdrawal pays its signed fixed amount.
- The chain, sequencer, bridge, token issuers, and RPC providers remain trusted or classical components.
- A malicious or incorrect precompile, chain upgrade, or unavailable chain can prevent verification or access.
- The SDK's integration and the precompile itself have not received an independent security audit in this project.
- GitHub Dependabot reported development-dependency alerts at the time of writing. Check the live alert list and update the toolchain before using sensitive CI or RPC workflows.

## Release gates

Before any real funds: repeat the live precompile probe after any SDK or precompile change; review exact digest and calldata compatibility through a deployed contract; test the deployed contract lifecycle; resolve or explicitly accept dependency alerts; obtain an independent smart-contract security review; and publish a clear recovery and risk notice.
