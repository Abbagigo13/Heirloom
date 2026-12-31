# Guidance for Coding Agents

## Project facts

- Heirloom is an experimental post-quantum inheritance vault for X Layer.
- The current code is a hardened-mode contract, local signer, operator scripts, web prototype, and tests. A production vault has been deployed and checked in, and a limited mainnet rehearsal has completed. Independent security review remains.
- Treat the README and focused documents as product/research context, but use Solidity and scripts as the source of truth for implemented behavior.
- Research claims about deadlines, wallet support, demand, precompile activation, or market facts are time-sensitive. Preserve evidence labels and verify before presenting them as current facts.

## Before editing

1. Check `git status` and do not overwrite or discard user changes.
2. Read the relevant contract, test, and documentation paths.
3. Keep changes scoped to the request. Ask before changing user-visible lifecycle, delay, custody, recovery, or deployment policy.
4. Do not add a dependency without checking version, ecosystem, license, and security advisories where tooling is available.

## Engineering rules

- Preserve fail-closed PQ verification: exact key/signature lengths and exactly 32 bytes of output with value `1`.
- Preserve domain separation and binding of chain ID, vault address, operation purpose, nonce/claim ID, epoch, and payout/amount parameters.
- Never add an ECDSA admin, proxy, upgrade key, or recovery bypass to hardened mode.
- Handle owner withdrawal scheduling, explicit cancellation, and active-claim replacement consistently with the contract tests and `security.md`.
- Keep secrets out of the repository, logs, examples, snapshots, and test fixtures. Use generated ephemeral test keys.
- Do not copy the SDK into the repository. Use the documented pinned checkout unless the user approves a different distribution strategy.
- Do not describe mock-backed tests as proof of cryptographic validity, chain compatibility, or audit coverage.
- Do not deploy or transfer real assets without explicit authorization.

## Validation commands

```sh
npm run build
npm test
XLAYER_PQC_JS_DIR=/path/to/xlayer-sdk/pqc/js npm run test:pq
```

The live precompile probe and rehearsal scripts read `X_LAYER_RPC_URL` from `.env` and require chain ID `196`. Report when they were not run; do not convert unavailable RPC access into a passing result.

## Review and handoff

- Report important limitations, failed checks, and unresolved security findings plainly.
- Keep changes uncommitted unless the user asks for a commit or publication.
- Before a PR, inspect the repository for a PR template and follow it if present.
