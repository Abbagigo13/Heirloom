# Demo script — 2 to 3 minute video

> Recorded demo: the 1:29 subtitled video posted at
> <https://x.com/0Xheirloom/status/2139246241254961252> is the video linked from the
> submission. It shows the live page, the on-chain transaction rows, the wallet picker (opened
> in a browser with no wallet extension, so no deposit is performed on camera), the simulation
> dashboard with its `Simulated` tags, and the real `npm run verify` output (71/71, and 72/72
> with the live precompile probe). The longer shot list below remains the plan for a full
> walkthrough that includes a real browser-wallet deposit.

Goal: a judge who has never seen the project should understand the problem, see real
proof-of-work on X Layer mainnet, and see the post-quantum check reject a forgery — within the
first 90 seconds. Record at 1080p, browser zoom 110% or more, terminal font at least 16 px.

## 0:00 – 0:15 · Hook

On screen: `https://heirloom-swart.vercel.app/live.html`

Script: "This is a vault on X Layer mainnet that releases your OKB to your heir if you stop
checking in. It has no admin key — not even an ECDSA one. Every owner action is signed with
ML-DSA-65, and the heir claims with SLH-DSA. Both are verified by X Layer's own precompiles."

## 0:15 – 0:45 · Real state, not a mock

On the same page, point at: vault address `0x35565436…96aa`, balance, owner inactive countdown
(`2027-03-31`), challenge period 30 days, epoch 2. Scroll to "Vault identity" and show the heir key
hash. Say the page reads chain state directly from X Layer and needs no wallet for that. Point at
the "On-chain transactions" list: deploy and check-in are tagged `Live`. Then click "Connect
wallet": the picker lists every wallet installed in this browser first (OKX Wallet, Rabby,
SubWallet, Phantom), with MetaMask and WalletConnect below. Connect one and show the address,
balance and `X Layer mainnet · chain ID 196`.

## 0:45 – 1:15 · A real deposit from the browser

Type a small amount (for example `0.0005` OKB), click "Deposit OKB live on X Layer", approve the
transaction in the wallet, and stay on screen until the tracker reads "Confirmed in block …" with
an explorer link. Scroll to the activity list so the new `Live` deposit row is visible.

Say: "That was a real OKB deposit into the mainnet vault, signed in my own wallet; the page never
saw my keys. Everything on this page is marked Live. The dashboard at `/app.html` is a separate
simulation where every row is marked Simulated. This is a deposit only — check-in, withdrawal and
claims still need the offline post-quantum keys and the CLI. The contract is not audited, so
deposit only a small amount you are willing to leave in it."

## 1:15 – 1:55 · Verify from chain data

Terminal, in the repo:

```sh
npm ci
npm run verify
```

Narrate while it runs: "This is the whole proof in one read-only command. It checks chain ID 196,
both vaults, the deploy receipt, and then decodes the real transactions. The 1,952-byte key inside
the check-in calldata hashes to the vault's ownerKeyHash — that is an ML-DSA-65 key that
authorised a real state change. The 32-byte key inside the claim calldata hashes to the
heirKeyHash — that is SLH-DSA. And the last check shows the rehearsal claim paid the full deposit."

Expected on screen: `71/71 checks passed`.

## 1:55 – 2:25 · Both precompiles accept valid, reject altered

```sh
XLAYER_PQC_JS_DIR=/path/to/xlayer-sdk/pqc/js npm run verify
```

Expected lines: `ML-DSA-65: valid signature accepted; altered message rejected`,
`SLH-DSA-SHA2-128s: valid signature accepted; altered message rejected`, then `72/72 checks passed`.
Say: "Same message with one bit flipped is rejected by both precompiles. That is the core
assumption of the vault, tested live on mainnet, not on a mock."

## 2:25 – 2:50 · The lifecycle that actually ran on mainnet

Show `testing.md`, rehearsal table. Walk the eight transactions in order: deploy → deposit →
check-in → schedule withdrawal → cancel withdrawal → claim 1 started → claim 1 cancelled by check-in
→ claim 2 started → claim 2 paid the heir `1e12` wei. Point out the gas numbers: check-in ~233k,
claim ~339k + 35k. Open one explorer link if it loads; otherwise stay on the table — every hash is
copyable.

Say the honest boundary: "Withdrawal execution, heir replacement and active-claim replacement have
not been run on mainnet yet; they are covered by unit tests with mock verifiers. The contract is not
audited."

## 2:50 – 3:00 · Close

On screen: repo README header.

Say: "The vault is immutable: no proxy, no pause, no owner backdoor. The owner key hash cannot be
rotated and the heir key is 64 bytes you can write on paper. Deposits are live from a browser
wallet; what is missing is an independent audit and browser-wallet signing for the post-quantum
actions — both are next. Everything here is in the repo:
github.com/Abbagigo13/Heirloom, live at heirloom-swart.vercel.app, and on X at 0xheirloom."

## Recording rules

- Never show key files, `.env`, seed phrases, or anything under `.heirloom-keys/`.
- Do not start a claim against the mainnet vault on camera. Use the recorded rehearsal, or a fresh
  short-parameter vault with disposable keys.
- A deposit on camera is a real, irreversible mainnet transaction. Use a small amount (for example
  `0.0005` OKB) you are willing to leave in the vault, and never show the wallet's secret recovery
  phrase. If the recording wallet holds no OKB, show the simulation dashboard instead, say it is
  simulated, and point at the `Simulated` chips.
- Do not cut away from any output that is less than what the script claims.
- Record the clip in one take where possible; a visible fresh `npm run verify` run is stronger than
  edited output.
