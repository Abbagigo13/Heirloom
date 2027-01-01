# Integrations

## X Layer PQ verifier precompiles

Target chain: X Layer mainnet, chain ID `196`.

| Algorithm | Address | Calldata |
|---|---|---|
| ML-DSA-65 / FIPS 204 | `0x786c617965720000000000000000000000000100` | `publicKey(1952) || signature(3309) || message` |
| SLH-DSA-SHA2-128s / FIPS 205 | `0x786c617965720000000000000000000000000101` | `publicKey(32) || message(32) || signature(7856)` |

The owner digest and SLH-DSA claim digest are 32 bytes. Expected output is one 32-byte word: integer `1` means valid, `0` means invalid. The contract fails closed on call failure, empty output, wrong output length, or any value other than `1`.

Run `scripts/probe-precompiles.mjs` with `X_LAYER_RPC_URL` before deployment and repeat it after SDK or precompile changes. It first verifies the endpoint's chain ID, then makes valid and altered-message calls for each scheme. The probe completed successfully on December 30, 2026 against `https://rpc.xlayer.tech` at chain ID `196`, block range `79892695`–`79892709`: both schemes accepted valid signatures and rejected altered messages.

## Pinned JavaScript SDK

Repository: [okx/xlayer-sdk](https://github.com/okx/xlayer-sdk)
Required revision: `82c58dda7632e152fcd47093e54093a62cacabfe`
Package directory: `pqc/js`

The package is ESM and is consumed from a local checkout. The signer checks the exact Git revision. Its SDK APIs provide key generation, hedged signing, local verification, and verifier calldata encoding. See [setup.md](setup.md) for cloning and dependency setup.

## Wallets, relayers, and UI

- **Relayer:** optional; anyone may submit a correctly signed operation. The signed digest, not `msg.sender`, establishes authority.
- **OKX Wallet PQ features:** optional and not a dependency. Research reported incomplete availability; verify current public support before planning around it.
- **Web UI:** landing page, browser-only simulation dashboard (`app.html`), and live vault page (`live.html`) implemented. The live page reads X Layer through a public RPC (`https://rpc.xlayer.tech`) and integrates browser wallets through EIP-6963 (OKX Wallet, Rabby, SubWallet, Phantom, MetaMask) with `wallet_switchEthereumChain` / `wallet_addEthereumChain` for chain ID 196. The browser only sends plain payable `deposit()` transactions; check-in, withdrawal, claim, and heir actions still require the CLI scripts and offline post-quantum keys. No secret key is exposed to or stored in a server-side component, and the UI spells out the chain, vault, deposit target, and what the browser cannot do.
- **Pump.fun:** research found no confirmed integration requirement. Do not invent a dependency solely from the co-hosted event title.

## Assets

The current contract holds native currency only. ERC-20/stablecoin support is future scope. If added, verify token addresses from authoritative sources and assess issuer freeze/blacklist behavior, token callbacks, and non-standard transfer semantics.

## Deployment

Hardhat includes an X Layer network entry. `scripts/deploy-vault.mjs` provides a parameterized deployment path, and `scripts/rehearse-vault.mjs` provides a gated real-signature lifecycle rehearsal.

- Mainnet vault: `0x35565436AFeF372f11e8f8ad9718038FD0d596aa`
- Production deploy transaction: `0x85ec91ffcdbe534ffb4a83e74af7c3d0a942355573427361a8310a339f002c43`
- Production check-in transaction: `0x4f6623847c34e9e0766f1e27c5e45bd96659270e6e02c09726734a8f150df1c9`
- The mainnet vault has only been deployed and checked in. `claim.mjs` and the transaction commands in `owner.mjs` have not been used on mainnet.
- Rehearsal vault: `0x24015Cc5F16e4e913DE62b7023d07a986C4891C0`
- Mainnet rehearsal covered deploy, deposit, check-in, withdrawal scheduling and cancellation, claim start, claim cancellation by check-in, and second-claim completion.
- Mainnet rehearsal did not cover withdrawal execution, heir replacement, or active-claim replacement.
- One bad owner signature and one bad heir signature were rejected in read-only calls on the rehearsal vault.

The contract has not received an independent security audit. Never treat a successful local mock test or the limited rehearsal as production approval.
