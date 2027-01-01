# Heirloom landing page

A dependency-free marketing site, a simulation dashboard, and a live vault page that connects a
browser wallet to read the mainnet vault and deposit real OKB, built for Heirloom. Deployed at <https://heirloom-swart.vercel.app>; on X as
<https://x.com/0Xheirloom>.

## Current project state

- Mainnet vault: `0x35565436AFeF372f11e8f8ad9718038FD0d596aa`
- Production deploy transaction: `0x85ec91ffcdbe534ffb4a83e74af7c3d0a942355573427361a8310a339f002c43`
- Production check-in transaction: `0x4f6623847c34e9e0766f1e27c5e45bd96659270e6e02c09726734a8f150df1c9`
- Rehearsal vault: `0x24015Cc5F16e4e913DE62b7023d07a986C4891C0`

The mainnet vault has only been deployed and checked in. `claim.mjs` and the transaction commands in `owner.mjs` have not been used on mainnet. The limited mainnet rehearsal covered deploy, deposit, check-in, withdrawal scheduling and cancellation, claim start, claim cancellation by check-in, and second-claim completion. It did not cover withdrawal execution, heir replacement, or active-claim replacement.

## Run locally

From the repository root:

```sh
python -m http.server 8080
```

Then open `http://localhost:8080/web/`.

Open the simulation dashboard at `http://localhost:8080/web/app.html` and the live vault page at
`http://localhost:8080/web/live.html`.

You can also open `web/index.html` directly in a browser. The page uses Google Fonts when available and falls back to system fonts offline.

## What is included

- Responsive editorial landing page
- Scroll-driven story section and lightweight live particle fields
- Accessible desktop and mobile navigation
- Interactive, explicitly labelled vault lifecycle simulation
- Responsive dashboard with overview, vault, heir, activity, and settings views
- Browser-persisted simulation state, forms, confirmations, notifications, and JSON export; every
  activity row is marked `Simulated` and the header badge reads `Simulation · no chain`
- Architecture, security, use-case, and FAQ sections
- Documentation overview with lifecycle, architecture, security, setup, and testing guidance
- Live vault page (`live.html`) that reads the deployed vault from X Layer mainnet through a public
  RPC and connects a browser wallet (EIP-6963 discovery: OKX Wallet, Rabby, SubWallet, Phantom,
  MetaMask) to send real OKB deposits
- Wallet picker modal (`wallet.js`, `wallet-core.js`) with installed wallets listed first, install
  links for the rest, wrong-network detection, `wallet_switchEthereumChain` / `wallet_addEthereumChain`
  for X Layer (chain ID 196), clear rejection errors, and silent reconnect from the last choice
- Mainnet transaction feed that merges `Deposited` logs from the last 1,800 blocks, deposits sent
  from this browser, and the default vault's deploy and check-in transactions, each labelled `Live`
- Privacy, Terms, and Copyright pages linked from both site footers
- Links to the repository's real project documentation
- Reduced-motion support and keyboard-visible focus states

## Boundaries

The simulation dashboard (`app.html`, `app.js`) runs entirely in the browser: it does not connect a
wallet, use an RPC connection, or submit a transaction, and its deposit, withdrawal, check-in,
claim, and heir actions update local simulated state only. Every row it shows is tagged `Simulated`.

The live page (`live.html`, `live.js`) reads the mainnet vault with public `eth_call` requests to
`https://rpc.xlayer.tech`; if the RPC is unavailable it shows an error and no vault data. Only when
a visitor chooses to connect does it ask the browser wallet for the public address and the network
(chain ID 196), and only the "Deposit OKB live on X Layer" button asks the wallet to sign and send a
plain `deposit()` transaction of native OKB. The page never sees keys or seed phrases, and it
cannot check in, withdraw, start a claim, or release a claim — those need the offline owner or heir
post-quantum keys. A deposit is a real, irreversible mainnet transfer into a contract that has not
received an independent security audit, so the page warns visitors to deposit only a small amount.
The wallet picker is desktop-browser only and lists WalletConnect as not available in this build.

## Design direction

The visual identity combines a warm archival palette, oversized editorial typography, monospaced technical annotations, and restrained ember motion. The goal is to feel like a durable institution for digital legacies rather than a generic SaaS product.
