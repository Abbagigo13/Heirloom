# Heirloom landing page

A dependency-free marketing site and interactive lifecycle prototype for Heirloom.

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

The simulation is client-side only. It does not connect a wallet, read chain state, sign a message, or submit a transaction. The page describes the current MVP accurately: native assets, one heir, mock-backed contract tests, and no production deployment.

The dashboard uses the same boundary. Its deposit, withdrawal, check-in, claim, and heir actions update local demo state only.

## Design direction

The visual identity combines a warm archival palette, oversized editorial typography, monospaced technical annotations, and restrained ember motion. The goal is to feel like a durable institution for digital legacies rather than a generic SaaS product.
