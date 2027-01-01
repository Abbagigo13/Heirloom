# Demo script — 2 to 3 minute video

Goal: a judge who has never seen the project should understand the problem, see real
proof-of-work on X Layer mainnet, and see the post-quantum check reject a forgery — within the
first 90 seconds. Record at 1080p, browser zoom 110% or more, terminal font at least 16 px.

## 0:00 – 0:15 · Hook

On screen: `https://heirloom-swart.vercel.app/live.html`

Script: "This is a vault on X Layer mainnet that releases your OKB to your heir if you stop
checking in. It has no admin key — not even an ECDSA one. Every owner action is signed with
ML-DSA-65, and the heir claims with SLH-DSA. Both are verified by X Layer's own precompiles."

## 0:15 – 0:40 · Real state, not a mock

On the same page, point at: vault address `0x35565436…96aa`, balance 0 OKB, owner inactive countdown
(`2027-03-31`), challenge period 30 days, epoch 2. Scroll to "Vault identity" and show the heir key
hash. Say the page is read-only and reads chain state directly; no wallet is connected.

## 0:40 – 1:20 · Verify from chain data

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

## 1:20 – 1:55 · Both precompiles accept valid, reject altered

```sh
XLAYER_PQC_JS_DIR=/path/to/xlayer-sdk/pqc/js npm run verify
```

Expected lines: `ML-DSA-65: valid signature accepted; altered message rejected`,
`SLH-DSA-SHA2-128s: valid signature accepted; altered message rejected`, then `72/72 checks passed`.
Say: "Same message with one bit flipped is rejected by both precompiles. That is the core
assumption of the vault, tested live on mainnet, not on a mock."

## 1:55 – 2:30 · The lifecycle that actually ran on mainnet

Show `testing.md`, rehearsal table. Walk the eight transactions in order: deploy → deposit →
check-in → schedule withdrawal → cancel withdrawal → claim 1 started → claim 1 cancelled by check-in
→ claim 2 started → claim 2 paid the heir `1e12` wei. Point out the gas numbers: check-in ~233k,
claim ~339k + 35k. Open one explorer link if it loads; otherwise stay on the table — every hash is
copyable.

Say the honest boundary: "Withdrawal execution, heir replacement and active-claim replacement have
not been run on mainnet yet; they are covered by unit tests with mock verifiers. The contract is not
audited."

## 2:30 – 3:00 · Close

On screen: repo README header.

Say: "The vault is immutable: no proxy, no pause, no owner backdoor. The owner key hash cannot be
rotated and the heir key is 64 bytes you can write on paper. What is missing is an independent
audit and a wallet-native flow — both are next. Everything here is in the repo:
github.com/Abbagigo13/Heirloom, live at heirloom-swart.vercel.app, and on X at 0xheirloom."

## Recording rules

- Never show key files, `.env`, seed phrases, or anything under `.heirloom-keys/`.
- Do not start a claim against the mainnet vault on camera. Use the recorded rehearsal, or a fresh
  short-parameter vault with disposable keys.
- Do not cut away from any output that is less than what the script claims.
- Record the clip in one take where possible; a visible fresh `npm run verify` run is stronger than
  edited output.
