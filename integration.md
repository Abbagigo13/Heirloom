# Integrations

## X Layer PQ verifier precompiles

Target chain: X Layer mainnet, chain ID `196`.

| Algorithm | Address | Calldata |
|---|---|---|
| ML-DSA-65 / FIPS 204 | `0x786c617965720000000000000000000000000100` | `publicKey(1952) || signature(3309) || message` |
| SLH-DSA-SHA2-128s / FIPS 205 | `0x786c617965720000000000000000000000000101` | `publicKey(32) || message(32) || signature(7856)` |

The owner digest and SLH-DSA claim digest are 32 bytes. Expected output is one 32-byte word: integer `1` means valid, `0` means invalid. The contract fails closed on call failure, empty output, wrong output length, or any value other than `1`.

Run `scripts/probe-precompiles.mjs` with `X_LAYER_RPC_URL` before deployment. It first verifies the endpoint's chain ID, then makes valid and altered-message calls for each scheme. The probe completed successfully on December 30, 2026 against `https://rpc.xlayer.tech` at chain ID `196`, block range `79892695`–`79892709`: both schemes accepted valid signatures and rejected altered messages.

## Pinned JavaScript SDK

Repository: [okx/xlayer-sdk](https://github.com/okx/xlayer-sdk)
Required revision: `82c58dda7632e152fcd47093e54093a62cacabfe`
Package directory: `pqc/js`

The package is ESM and is consumed from a local checkout. The signer checks the exact Git revision. Its SDK APIs provide key generation, hedged signing, local verification, and verifier calldata encoding. See [setup.md](setup.md) for cloning and dependency setup.

## Wallets, relayers, and UI

- **Relayer:** optional; anyone may submit a correctly signed operation. The signed digest, not `msg.sender`, establishes authority.
- **OKX Wallet PQ features:** optional and not a dependency. Research reported incomplete availability; verify current public support before planning around it.
- **Web UI:** landing page and demo dashboard implemented. No wallet or RPC integration exists yet. A future live UI must never expose or store secret keys in a server-side component and should make chain, vault, payout, delay, and signature intent explicit.
- **Pump.fun:** research found no confirmed integration requirement. Do not invent a dependency solely from the co-hosted event title.

## Assets

The current contract holds native currency only. ERC-20/stablecoin support is future scope. If added, verify token addresses from authoritative sources and assess issuer freeze/blacklist behavior, token callbacks, and non-standard transfer semantics.

## Deployment

Hardhat includes an X Layer network entry. `scripts/deploy-vault.mjs` provides a parameterized deployment path, and `scripts/rehearse-vault.mjs` provides a gated real-signature lifecycle rehearsal. No production deployment or live vault rehearsal has been performed. Never deploy based solely on a successful local mock test; require live precompile probe results, tested constructor parameters, an approved rehearsal, and independent review first.
