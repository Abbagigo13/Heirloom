# Architecture

## Current system

```text
Owner PQ key ── signs ML-DSA operation digest ─┐
                                               ├─ relayer / transaction sender
Heir PQ key ─── signs SLH-DSA claim digest ────┘
                                                      │
                                                      ▼
             Immutable HeirloomVault contract (one per vault)
                 │                           │
                 ▼                           ▼
       X Layer ML-DSA precompile     X Layer SLH-DSA precompile
```

The off-chain signer is `scripts/pq-signer.mjs`; it imports the pinned SDK from a local checkout. The live probe is `scripts/probe-precompiles.mjs`. Operator scripts support check-in, claim, withdrawal, and heir actions. A marketing site, a browser-only simulation dashboard (`web/app.html`, no wallet or RPC), and a live vault page (`web/live.html`) exist: the live page reads the vault over a public RPC and connects a browser wallet via EIP-6963 to send plain OKB `deposit()` transactions, while every post-quantum action stays in the operator scripts. Deployment and rehearsal scripts exist; there is no automated relayer.

## Contract deployment and state

`HeirloomVault` is deployed with:

- Keccak-256 hash of the owner's 1,952-byte ML-DSA-65 public key.
- Keccak-256 hash of the heir's 32-byte SLH-DSA-SHA2-128s public key.
- Inactivity and challenge durations in seconds.
- ML-DSA and SLH-DSA precompile addresses.

The contract initializes `lastCheckIn` to deployment time and the epoch to `1`. There is no setter for the durations or owner commitment. The heir commitment can be changed through an owner-signed action, except during an active claim.

Tracked state includes the heir hash, last check-in, epoch, active claim, pending owner withdrawal, consumed owner nonces, and consumed claim IDs. Native assets are held by the contract balance.

## Lifecycle

1. **Deposit:** payable `deposit()` or a direct native transfer funds the vault.
2. **Check-in:** a relayer submits the owner's ML-DSA public key, signature, and nonce. A valid check-in updates `lastCheckIn`, increments the epoch, and cancels an active claim.
3. **Heir update:** the owner signs a digest binding the new heir key hash; updates are blocked during a claim.
4. **Owner withdrawal:** a signed withdrawal fixes recipient and amount and creates one pending withdrawal. Anyone may execute it after `challengePeriod`; a fresh owner signature can cancel it.
5. **Claim start:** after inactivity, the heir submits the public key and a signature binding chain, vault, claim ID, payout, and epoch. Starting a valid claim cancels any pending owner withdrawal. A newly signed claim may replace an active claim, cancelling the old claim and restarting the challenge window.
6. **Claim completion:** after `challengePeriod`, anyone may complete the matching claim. The contract transfers its full remaining balance to the signed payout address.

## Signature and precompile boundary

Both operations sign a 32-byte Keccak-256 digest of Solidity `abi.encode` data with a purpose string and domain fields. The precompiles use an empty context, so purpose and domain separation are performed by the contract's digest.

| Scheme | Precompile address | Input layout | Output |
|---|---|---|---|
| ML-DSA-65 | `0x786c617965720000000000000000000000000100` | `pk(1952) || sig(3309) || msg(32)` | 32-byte word; integer `1` is valid |
| SLH-DSA-SHA2-128s | `0x786c617965720000000000000000000000000101` | `pk(32) || msg(32) || sig(7856)` | 32-byte word; integer `1` is valid |

The ordering differs between the two schemes. Contract verification checks the expected key/signature lengths and accepts only a successful `staticcall` with exactly 32 bytes equal to `1`.

## Design properties and limitations

- The contract has no ECDSA owner/admin route, upgrade, pause, or proxy.
- Relayers are untrusted and may submit signed operations, but cannot change signed parameters.
- An immutable deployment minimizes admin compromise but prevents code fixes and key recovery.
- No token integration, automated relayer, multiple heirs, or production-ready operational runbook exists yet. A mainnet vault and limited mainnet rehearsal exist, but withdrawal execution, heir replacement, and active-claim replacement have not been run on mainnet.
- This architecture does not protect the chain, bridge, sequencer, RPC, EOA transaction signing, or funds outside the vault.
