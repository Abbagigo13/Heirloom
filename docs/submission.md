# Hackathon submission — Heirloom

Event: OKX X Layer × Pump.fun, Post-Quantum Season (official page:
<https://web3.okx.com/xlayer/build-x-series>). Submission window: Dec 30, 2026 – Jan 6, 2027,
23:59 UTC. This file holds the description fields the event asks for, ready to paste into the
registration form.

| | |
| --- | --- |
| Project | Heirloom — post-quantum digital asset inheritance vault on X Layer |
| Repository | <https://github.com/Abbagigo13/Heirloom> |
| Live site | <https://heirloom-swart.vercel.app> |
| Live vault (connect wallet, real OKB deposits) | <https://heirloom-swart.vercel.app/live.html> |
| Simulation dashboard (browser only) | <https://heirloom-swart.vercel.app/app.html> |
| X / Twitter | <https://x.com/0Xheirloom> |
| Demo video (1:29, subtitled, posted on X) | <https://x.com/0Xheirloom/status/2139246241254961252> |
| Mainnet vault | `0x35565436AFeF372f11e8f8ad9718038FD0d596aa` (chain ID 196) |

## Overview

Heirloom is an immutable inheritance vault on X Layer mainnet. An owner registers an heir, deposits
native OKB and checks in from time to time. If the owner stops checking in for the inactivity
period (90 days on the mainnet vault), the heir can start a claim; after a public challenge window
(30 days) the balance is released to the heir.

Both sides of the vault are authorized by post-quantum signatures verified inside X Layer's
mainnet precompiles: ML-DSA-65 for every owner action (check-in, heir change, withdrawal scheduling
and cancellation), and SLH-DSA-SHA2-128s for the heir's claim. There is no admin key, no upgrade
proxy, no pause switch and no ECDSA role in the contract — a leak of an owner's ordinary wallet key
cannot move or reconfigure the vault while the post-quantum key is held privately.

Everything in this submission was built during the event window (Dec 30–31, 2026, with
verification tooling added Jan 1, 2027) and is public in the repository's commit history.

## Team information

Solo builder: **Abbagigo13** — GitHub <https://github.com/Abbagigo13>, X <https://x.com/0Xheirloom>.

Role: everything — protocol design, the Solidity contract, the post-quantum signer tooling, the
CLI operator scripts, the web pages, the mainnet deployment and the mainnet rehearsal. The 17 original
commits are dated Dec 30–31, 2026. No other contributors, advisors or auditors are
engaged; the contract has not been independently audited.

## Target users

- **Primary: the self-custody holder who dislikes custodians.** Someone who holds native assets on
  X Layer, is comfortable running a command-line tool a few times a year, and wants a fallback that
  does not depend on a company surviving or on a wallet vendor supporting inheritance. Their heir
  is usually less technical, which is why the heir credential is a 64-byte SLH-DSA secret key that
  can be written on paper and needs no wallet support to use.
- **Channel customers: wallets, custodians and estate-planning services** that want an inheritance
  feature without designing and auditing post-quantum verification themselves.

The honest limit: a visitor can now connect a browser wallet on the live page and deposit real OKB
into the mainnet vault, but the rest of the lifecycle — check-in, withdrawal scheduling and
execution, claims and heir changes — still requires the CLI scripts and offline post-quantum keys,
so the current addressable owner is technical. The simulation dashboard is browser-only and tags
every action `Simulated`. Broader usability (wallet-native post-quantum signing, multi-asset
support) is the next product step, not a current claim.

## Business model

Pre-revenue. No revenue, customers, LOIs or token. The plan:

1. **Hosted service subscription (consumer).** Creating a vault and claiming are free — the
   contracts take no fee. A paid tier (~$5 per vault per month) covers check-in reminders by email
   and X notification, heir onboarding, and the multi-heir / multi-asset version of the vault.
   Reference point: established Bitcoin inheritance services charge end users hundreds to thousands
   of dollars a year for comparable planning and support (see the comparison sources in the
   [research memo](research.md), section 18).
2. **White-label licence (wallets and custodians).** The vault contracts, the signed-message
   formats and the verifier tooling are licensed per deployment to wallets or regional custodians
   that want an inheritance feature. The buyer saves writing and auditing post-quantum verification
   and claim flows. Annual licence plus integration work; pricing to be set with the first pilot.
3. **Support tier for high-value vaults.** Assisted setup and a periodic key-backup review, priced
   per year, with an explicit statement that Heirloom never holds keys.

Unit economics look workable because the on-chain cost is small: a check-in uses about 233k gas and
a full claim about 373k gas across two transactions (measured on mainnet, see
[testing.md](../testing.md)); the cost of the service is reminders and support, not chain fees.
Distribution starts with a pilot through one wallet or X Layer community rather than paid
acquisition.

First 90-day milestones: one wallet or community pilot; 100 vaults created; first paying
subscribers; an independent review of the contract engaged before any paid custody-adjacent
service is offered.

## Post-quantum application

- **ML-DSA-65 (FIPS 204)** — the owner key. `keccak256(publicKey)` is stored as the immutable
  `ownerKeyHash`. Every owner action sends the 1,952-byte public key and the 3,309-byte signature;
  the contract builds a domain-separated digest and calls precompile
  `0x786C617965720000000000000000000000000100` with `staticcall`. Any response other than a 32-byte
  word equal to 1 is a revert.
- **SLH-DSA-SHA2-128s (FIPS 205)** — the heir key. The 32-byte public key hashes to `heirKeyHash`;
  the heir signs a digest binding chain ID, vault address, claim ID, payout address and epoch, and
  the contract calls precompile `0x786C617965720000000000000000000000000101`. The secret key is
  64 bytes and stateless, so it can be backed up on paper for decades.
- **Domain separation** on every message (purpose tag, chain ID, vault address, epoch, nonce or
  claim ID, plus the action parameters) because the precompiles verify with an empty context
  string. Claims are single-use and bound to the epoch, and a check-in increments the epoch, which
  invalidates any signature bound to the old one.
- **SDK** — key generation, signing and calldata encoding use OKX's `xlayer-sdk` at pinned commit
  `82c58dda7632e152fcd47093e54093a62cacabfe` (`pqc/js`).

Limits stated plainly: the owner's gas wallet, the chain, the sequencer and the bridge remain
classical; funds are classical before deposit and after withdrawal; the owner key hash is
immutable, so the post-quantum key cannot be rotated.

## Contract addresses and transaction links

X Layer mainnet, chain ID 196. Explorer:
`https://web3.okx.com/explorer/xlayer/tx/<hash>`.

Mainnet vault: `0x35565436AFeF372f11e8f8ad9718038FD0d596aa`

- Deploy: `0x85ec91ffcdbe534ffb4a83e74af7c3d0a942355573427361a8310a339f002c43`
- Owner check-in (ML-DSA-65, epoch 2): `0x4f6623847c34e9e0766f1e27c5e45bd96659270e6e02c09726734a8f150df1c9`

Rehearsal vault (60 s inactivity / 20 s challenge, full lifecycle with real signatures):
`0x24015Cc5F16e4e913DE62b7023d07a986C4891C0`

- Deploy: `0xf6797401cf9b834910567655173ab47ffb6793d8059af6b2b8ece30e16abf407`
- Deposit 0.000001 OKB: `0xe2dae78e27a8fcff0fcc8dcdf49140c205a1b45f3d0076dfc4634372a3910a1a`
- Check-in: `0xbd5572143071668be5fac4e741b388803ab8f472ff762711751f5973e1b0d005`
- Schedule withdrawal: `0xd88da1db974e520a7d982e26991ffb47aac3dbcdf7383421f018573e33f92614`
- Cancel withdrawal: `0x930ee7754359bdce2fa96797140ab87b37390fa48b1a4ebf9fc7f5f47874967d`
- Start claim 1: `0x50c6362b1bb5865695e6946ff684ee0000d04b8136d8d539e898fd78e1e61254`
- Check-in cancels claim 1: `0x678cb787901f7906cb4c8fdf4b9079220c01736fb75307c0d0c467a3b5e64577`
- Start claim 2: `0xe8cea7dd261b9f554191dda14a13a7da35ea4beabf920e7b1a990e491bf7df61`
- Claim 2 pays the heir 0.000001 OKB: `0x4b12410c3016c3af84be1bb86c23e6999c492b7b31b0a225d8a196d83af41250`

Run `npm ci && npm run verify` to re-check all of the above from chain data in under a minute.

## What was built during the event window

| Date (UTC) | Work |
| --- | --- |
| Dec 30, 13:34 – 20:44 | Repository created; hardened-mode vault contract; owner and heir post-quantum signer; delayed withdrawals; operator scripts; landing page and dashboard prototype; live precompile probe |
| Dec 31, 09:50 | Mainnet vault deployed and checked in with a real ML-DSA-65 signature |
| Dec 31, ~09:30 – 10:00 | Mainnet rehearsal of the full lifecycle (table above); locked-claim fix deployed |
| Dec 31, 10:38 – 19:54 | Read-only live vault page; heir chooses payout address at claim time |
| Jan 1 | `npm run verify`, nine negative contract tests, documentation restructure; live wallet connection on the live page (EIP-6963 picker, X Layer switch/add, real OKB `deposit()`), simulation/live tagging across the site, wallet unit tests |

## Demo and verification

- Live page: <https://heirloom-swart.vercel.app/live.html> reads the mainnet vault directly from
  X Layer and shows the vault identity, balance, last check-in, epoch and the date a claim could
  start. Reads need no wallet. A visitor can connect a browser wallet (OKX Wallet, Rabby,
  SubWallet, Phantom or MetaMask through EIP-6963), switch to or add X Layer (chain ID 196), and
  send a real OKB `deposit()` transaction signed in their own wallet; the page never sees keys.
  Every on-chain row and the status feed are tagged `Live`, and the wallet picker lists installed
  wallets first (screenshot: [wallet-modal.png](wallet-modal.png); live page: [live.png](live.png)).
- Simulation dashboard: <https://heirloom-swart.vercel.app/app.html> is a browser-only simulation
  with no wallet or RPC; its header reads `Simulation · no chain` and every activity row carries a
  `Simulated` chip.
- Verifier: `npm run verify` (71/71 checks; 72/72 with the pinned SDK and the live precompile probe).
- Video script: [demo-script.md](demo-script.md).

## Known limitations (disclosed, not hidden)

- Not independently audited. Do not deposit valuable assets.
- Post-quantum signing is CLI-only with plaintext key files (mode 0600). The browser wallet on the
  live page can only send plain OKB deposits; check-in, withdrawal, claim and release still need
  the CLI and offline keys, and the browser wallet integration is desktop-only (WalletConnect is
  shown as not available in this build).
- Native OKB only, one heir, no ERC-20 support; no key rotation for the owner.
- Withdrawal execution, heir replacement and active-claim replacement have not been run on
  mainnet; they are covered by mock-backed unit tests only.
- Contract source is not verified on the OKX explorer yet.
- A previously signed but unused heir claim can be replayed by anyone to restart the challenge
  window until the owner's next check-in (documented in [security.md](../security.md)).
