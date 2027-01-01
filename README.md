# Heirloom — post-quantum digital asset inheritance on X Layer

Set an heir, check in while you are active, and if you stop, a post-quantum signature releases the
vault to your heir after a public challenge window. The vault has no admin key, no upgrade path and
no pause switch — not even an ECDSA one.

| | |
| --- | --- |
| Live site | <https://heirloom-swart.vercel.app> |
| Read-only mainnet view | <https://heirloom-swart.vercel.app/live.html> |
| X / Twitter | <https://x.com/0Xheirloom> |
| Repository | <https://github.com/Abbagigo13/Heirloom> |
| Event | OKX X Layer × Pump.fun Post-Quantum Season hackathon (Dec 30, 2026 – Jan 6, 2027) |

![The live vault page reading the mainnet vault at block 80,029,243](docs/live.png)

## What it does

- **Owner path.** Check-ins, heir changes, withdrawal scheduling/cancellation and withdrawal
  cancellation are authorized by an **ML-DSA-65** signature (FIPS 204) verified by X Layer's
  mainnet precompile `0x786C617965720000000000000000000000000100`. No ECDSA address has authority
  over the vault.
- **Heir path.** After the inactivity period the heir starts a claim by submitting an
  **SLH-DSA-SHA2-128s** signature (FIPS 205) verified by precompile `0x786C617965720000000000000000000000000101`.
  The heir secret key is 64 bytes, stateless, and small enough to write on paper.
- **Challenge window.** The owner can cancel a started claim with one check-in. A check-in bumps the
  epoch, which invalidates every signature bound to the old epoch.
- **No admin.** The contract is immutable. There is no owner-only withdrawal that bypasses the
  post-quantum path, and anyone can relay a signed message (the transaction sender holds no
  authority).

## Live on X Layer mainnet

| | |
| --- | --- |
| Mainnet vault | `0x35565436AFeF372f11e8f8ad9718038FD0d596aa` |
| Network | X Layer mainnet, chain ID 196 |
| Inactivity / challenge period | 90 days / 30 days |
| Owner key hash | `0xa9c246b3fe46fec3234abdf829fee17c399b3286ba9e076c8a14b56963798da8` |
| Heir key hash | `0x7641a3949d1b96af83bda897ce2c06a3bdee13fefd9f35e7a6f402b49cc36cb0` |
| Deploy transaction | `0x85ec91ffcdbe534ffb4a83e74af7c3d0a942355573427361a8310a339f002c43` (block 79,941,436) |
| Check-in transaction | `0x4f6623847c34e9e0766f1e27c5e45bd96659270e6e02c09726734a8f150df1c9` (block 79,941,595, epoch 2) |

The mainnet vault has been deployed and checked in once. No claim has been started against it, and
its balance is 0 OKB. Its owner key and heir key are software-held files that are not in this repo.

### Mainnet rehearsal

A second vault with short demo parameters (60 s inactivity / 20 s challenge) was used to run the
full lifecycle on mainnet with real post-quantum signatures:

| Step | Transaction |
| --- | --- |
| Deploy rehearsal vault `0x24015Cc5F16e4e913DE62b7023d07a986C4891C0` | see [testing.md](testing.md) |
| Deposit 0.000001 OKB (`1e12` wei) | `0xe2dae78e27a8fcff0fcc8dcdf49140c205a1b45f3d0076dfc4634372a3910a1a` |
| Owner check-in (ML-DSA-65) | `0xbd5572143071668be5fac4e741b388803ab8f472ff762711751f5973e1b0d005` |
| Owner schedules a withdrawal (ML-DSA-65) | `0xd88da1db974e520a7d982e26991ffb47aac3dbcdf7383421f018573e33f92614` |
| Owner cancels the withdrawal (ML-DSA-65) | `0x930ee7754359bdce2fa96797140ab87b37390fa48b1a4ebf9fc7f5f47874967d` |
| Heir starts claim 1 (SLH-DSA) | `0x50c6362b1bb5865695e6946ff684ee0000d04b8136d8d539e898fd78e1e61254` |
| Owner check-in cancels claim 1 (ML-DSA-65) | `0x678cb787901f7906cb4c8fdf4b9079220c01736fb75307c0d0c467a3b5e64577` |
| Heir starts claim 2 (SLH-DSA) | `0xe8cea7dd261b9f554191dda14a13a7da35ea4beabf920e7b1a990e491bf7df61` |
| Claim 2 pays the heir `1e12` wei | `0x4b12410c3016c3af84be1bb86c23e6999c492b7b31b0a225d8a196d83af41250` |

Not yet run on mainnet: withdrawal execution, heir replacement, active-claim replacement. The
contract source is not verified on the OKX explorer yet; `npm run verify` is the fastest way to
confirm the deployed bytecode behaves as described.

## Verify in 60 seconds

Read-only. Nothing below signs or submits a transaction.

```sh
npm ci
npm run verify
```

`npm run verify` ([scripts/verify.mjs](scripts/verify.mjs)) connects to `https://rpc.xlayer.tech`
(or `X_LAYER_RPC_URL`), then:

1. Checks chain ID 196 and reads both vaults.
2. Checks the mainnet vault's code, `ownerKeyHash`, `heirKeyHash`, 90-day inactivity period,
   30-day challenge period, epoch and last check-in.
3. Checks the deploy receipt created the vault address, and decodes the check-in calldata:
   the 1,952-byte ML-DSA-65 public key must hash to `ownerKeyHash`, and the `CheckedIn` event must
   report epoch 2.
4. Replays all eight rehearsal transactions from their receipts, checks the decoded calldata
   (including `keccak256(heirPublicKey) == heirKeyHash`), and checks the payout amount and final
   balance.
5. With `XLAYER_PQC_JS_DIR` set to the pinned OKX SDK's `pqc/js` directory, also runs both
   precompiles live: one valid and one altered signature per scheme.

Expected result: `71/71 checks passed` without the SDK, `72/72` with it. Rehearsal and probe
transactions, with gas and calldata sizes, are recorded in [testing.md](testing.md).

## What is real, and what is not yet

Real and verifiable on chain: the two vaults, the precompile verification of both post-quantum
signature schemes, the eight-step rehearsal, gas numbers, and the source in this repository.

Not done yet, and not claimed:

- The contract has **not** been independently audited. Do not deposit valuable assets.
- Owner signing is CLI-only (`scripts/check-in.mjs`, `owner.mjs`, `claim.mjs`), with plaintext
  key files (`0600`) and no wallet or browser signing.
- The web dashboard (`app.html`) is a simulation. The live page (`live.html`) is read-only.
- Native OKB only, one heir, no ERC-20 support yet.
- The owner key hash is immutable, so the owner cannot rotate their post-quantum key.
- Anything outside the vault stays classical: the owner's gas wallet, X Layer, the bridge, and
  assets before deposit or after withdrawal.
- Leaked heir signatures: anyone holding a previously signed but unused heir claim can submit it
  and restart the challenge window until the owner next checks in. See [security.md](security.md).

## Tests

| What | Command | Result |
| --- | --- | --- |
| Contract tests (mock precompiles) | `npm test` | 18 passing, 1 pending live test |
| PQ signer tests (real signatures, pinned SDK) | `npm run test:pq` | 3 passing |
| Mainnet verifier | `npm run verify` | 71/71, or 72/72 with SDK probe |
| Live contract rehearsal | `npm run test:live` | needs funded test keys; skipped by default |

Run `npm test` and `XLAYER_PQC_JS_DIR=… npm run test:pq` locally before pushing.

## Documentation

- [Submission answers](docs/submission.md): overview, team, target users, business model,
  post-quantum use, addresses and transaction links.
- [Testing](testing.md): what was run, on which network, with gas and calldata evidence.
- [Security](security.md): threat model, guarantees, known gaps.
- [Architecture](architecture.md): contract, digest domains and off-chain components.
- [Setup](setup.md): build, key generation, deploy and operate from scratch.
- [Integrations](integration.md): X Layer precompiles, OKX SDK.
- [Product requirements](prd.md) and [hackathon context](hackathon.md).
- [Research memo](docs/research.md): the December 31 design notes and competitive research,
  including its self-criticism, kept for transparency.
- [Demo script](docs/demo-script.md): shot list for a 2–3 minute video.
- [Web prototype notes](web/README.md) and [coding-agent guidance](agents.md).

## Deploy your own

See [setup.md](setup.md). You need Node 20+, an X Layer mainnet RPC, a gas-only EOA, and the pinned
OKX PQC SDK checkout (`okx/xlayer-sdk` at `82c58dda7632e152fcd47093e54093a62cacabfe`). Before
deploying, run `XLAYER_PQC_JS_DIR=… X_LAYER_RPC_URL=… node scripts/probe-precompiles.mjs`.
