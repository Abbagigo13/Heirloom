# Heirloom landing page

A dependency-free marketing site and interactive lifecycle prototype for Heirloom.

## Current project state

- Production vault: `0x35565436AFeF372f11e8f8ad9718038FD0d596aa`
- Production deploy transaction: `0x85ec91ffcdbe534ffb4a83e74af7c3d0a942355573427361a8310a339f002c43`
- Production check-in transaction: `0x4f6623847c34e9e0766f1e27c5e45bd96659270e6e02c09726734a8f150df1c9`
- Rehearsal vault: `0x24015Cc5F16e4e913DE62b7023d07a986C4891C0`

The production vault has only been deployed and checked in. `claim.mjs` and the transaction commands in `owner.mjs` have not been used on mainnet. The limited mainnet rehearsal covered deploy, deposit, check-in, withdrawal scheduling and cancellation, claim start, claim cancellation by check-in, and second-claim completion. It did not cover withdrawal execution, heir replacement, or active-claim replacement.

## Run locally

From the repository root:

```sh
python -m http.server 8080
```

Then open `http://localhost:8080/web/`.

Open the dashboard prototype at `http://localhost:8080/web/app.html`.

You can also open `web/index.html` directly in a browser. The page uses Google Fonts when available and falls back to system fonts offline.

## What is included

- Responsive editorial landing page
- Scroll-driven story section and lightweight live particle fields
- Accessible desktop and mobile navigation
- Interactive, explicitly labelled vault lifecycle simulation
- Responsive dashboard with overview, vault, heir, activity, and settings views
- Browser-persisted demo state, forms, confirmations, notifications, and JSON export
- Architecture, security, use-case, and FAQ sections
- Documentation overview with lifecycle, architecture, security, setup, and testing guidance
- Privacy, Terms, and Copyright pages linked from both site footers
- Links to the repository's real project documentation
- Reduced-motion support and keyboard-visible focus states

## Boundaries

The website and dashboard are client-side only. They do not connect a wallet, read chain state, sign a message, or submit a transaction. A production vault exists, but this website does not interact with it. The contract has not received an independent security audit.

The dashboard uses the same boundary. Its deposit, withdrawal, check-in, claim, and heir actions update local demo state only.

## Design direction

The visual identity combines a warm archival palette, oversized editorial typography, monospaced technical annotations, and restrained ember motion. The goal is to feel like a durable institution for digital legacies rather than a generic SaaS product.
