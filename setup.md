# Setup

## Requirements

- Node.js 20.19 or newer for the pinned PQ JavaScript SDK.
- npm.
- Git.
- An X Layer mainnet RPC endpoint for the live precompile probe and operator scripts. Keep RPC credentials out of source control.

## Install the project

From the repository root:

```sh
npm ci
npm run build
npm test
```

Hardhat uses the locally installed `solc` package, so compilation does not need to download a compiler during the build.

## Environment file

Copy the template and fill in your own values:

```powershell
Copy-Item .env.example .env
```

On macOS or Linux:

```sh
cp .env.example .env
```

Hardhat and the deployment/rehearsal scripts automatically load `.env` from the project root. `.env` is ignored by Git; never commit it or share its contents. The deployer private key should be a dedicated, minimally funded wallet—not your main wallet.

## Current deployed contracts

### Production vault

- Address: `0x35565436AFeF372f11e8f8ad9718038FD0d596aa`
- Chain: X Layer mainnet (`196`)
- Inactivity: 90 days
- Challenge: 30 days
- Balance when last checked: `0 OKB`
- Deploy transaction: `0x85ec91ffcdbe534ffb4a83e74af7c3d0a942355573427361a8310a339f002c43`
- Check-in transaction: `0x4f6623847c34e9e0766f1e27c5e45bd96659270e6e02c09726734a8f150df1c9`

The production vault has only been deployed and checked in. `claim.mjs` and the transaction commands in `owner.mjs` have not been run against this vault on mainnet.

### Rehearsal vault

- Address: `0x24015Cc5F16e4e913DE62b7023d07a986C4891C0`

The mainnet rehearsal covered deploy, deposit, check-in, scheduling and cancelling a withdrawal, starting a claim, cancelling it by check-in, and completing a second claim. It did not cover executing a withdrawal, replacing the heir, or replacing an active claim.

## Set up the pinned PQ SDK

The SDK package is currently consumed from a local checkout rather than npm. Clone and pin it:

```sh
git clone https://github.com/okx/xlayer-sdk.git
cd xlayer-sdk
git checkout 82c58dda7632e152fcd47093e54093a62cacabfe
cd pqc/js
npm ci --omit=dev
```

Return to the Heirloom repository for commands below. Set `XLAYER_PQC_JS_DIR` in `.env` to the SDK checkout's `pqc/js` directory. The signer checks the checkout's Git commit and refuses a different revision.

```sh
npm run test:pq
```

## Signing key files

The CLI stores keys as JSON files with owner-only permissions. On POSIX systems it uses mode `0600`; on Windows it replaces the file ACL with a single Full Control entry for the current user. It refuses to overwrite an existing file and refuses to sign with a key file whose permissions allow other users. Keep keys out of Git; `.heirloom-keys/` is ignored.

```sh
mkdir -p .heirloom-keys
node scripts/pq-signer.mjs generate ml-dsa .heirloom-keys/owner.json
node scripts/pq-signer.mjs generate slh-dsa .heirloom-keys/heir.json
```

The CLI prints public keys and their hashes, never the secret key. To build an owner check-in digest and sign it:

```sh
node scripts/pq-signer.mjs digest check-in 196 <vault-address> <epoch> <nonce>
node scripts/pq-signer.mjs sign ml-dsa .heirloom-keys/owner.json <32-byte-digest>
```

For `withdraw`, provide recipient and amount in wei after the common chain, vault, epoch, and nonce arguments. For `cancel-withdrawal`, provide the pending withdrawal nonce. Claim digests use:

```sh
node scripts/pq-signer.mjs digest claim 196 <vault-address> <claim-id> <payout-address> <epoch>
node scripts/pq-signer.mjs sign slh-dsa .heirloom-keys/heir.json <32-byte-digest>
```

Protect backups as carefully as the original key files. File permissions do not encrypt keys or protect them from malware or a compromised account.

## Operator scripts

The scripts below read `X_LAYER_RPC_URL` from `.env`. Every command except `owner.mjs status` sends a transaction and also requires `DEPLOYER_PRIVATE_KEY` in `.env`. That wallet pays gas only; the ML-DSA or SLH-DSA key file supplies the vault authorization.

Run these from the project root in PowerShell. Replace `<vault>`, `<owner-key-file>`, `<heir-key-file>`, `<payout-address>`, `<to-address>`, `<amount-okb>`, and `<new-heir-key-hash>` with your own values. Never paste secret keys into a terminal, issue, or chat.

### Read status

```powershell
node scripts/owner.mjs status <vault>
```

This prints the balance, heir key hash, next check-in deadline, pending withdrawal, and active claim. It does not send a transaction.

### Owner check-in

```powershell
node scripts/check-in.mjs <vault> <owner-key-file>
```

This signs and submits an owner check-in. It resets the inactivity timer, increments the epoch, and cancels an active claim.

### Heir claim

Start a claim after the inactivity period:

```powershell
node scripts/claim.mjs start <vault> <heir-key-file> <payout-address>
```

Finish the active claim after its challenge period:

```powershell
node scripts/claim.mjs finish <vault>
```

A newly signed claim can replace an active claim and restart the challenge window. Anyone holding an unused heir claim signature can submit it until the owner next checks in.

### Owner withdrawal

Schedule a delayed withdrawal:

```powershell
node scripts/owner.mjs withdraw <vault> <owner-key-file> <to-address> <amount-okb>
```

Cancel the pending withdrawal:

```powershell
node scripts/owner.mjs cancel <vault> <owner-key-file>
```

Execute the pending withdrawal after its challenge period:

```powershell
node scripts/owner.mjs execute <vault>
```

### Replace the heir

```powershell
node scripts/owner.mjs replace-heir <vault> <owner-key-file> <new-heir-key-hash>
```

The new heir hash must be a 32-byte `0x` value. Heir replacement is blocked while an heir claim is active.

### Mainnet usage limits

The production vault has only been deployed and checked in. The claim and owner transaction scripts have not been used on mainnet. The rehearsal vault was used for the limited mainnet rehearsal described above; withdrawal execution, heir replacement, and active-claim replacement were not run on mainnet.

## Live precompile probe

The probe reads `X_LAYER_RPC_URL` and `XLAYER_PQC_JS_DIR` from `.env`. It generates ephemeral keys, verifies signatures locally, and checks that both precompiles accept valid signatures and reject altered messages:

```sh
node scripts/probe-precompiles.mjs
```

Do not put a private-key-bearing RPC URL in shell history or shared logs. The probe does not deploy contracts or move assets.

## Deployment script

`scripts/deploy-vault.mjs` deploys an immutable `HeirloomVault` to X Layer mainnet. It requires an explicit confirmation, a funded deployer key, reviewed periods, and either public keys or key hashes:

Fill in the RPC, deployer key, owner/heir public keys or hashes, and reviewed periods in `.env`. When you are ready to authorize the deployment, set `CONFIRM_DEPLOY=I_UNDERSTAND` in `.env`, then run:

```sh
npm run deploy:xlayer
```

You may replace `OWNER_PUBLIC_KEY` and `HEIR_PUBLIC_KEY` with `OWNER_KEY_HASH` and `HEIR_KEY_HASH`. Never commit or print the deployer private key. Do not run the deployment until the constructor parameters and target network have been explicitly approved.

## Deployed-contract rehearsal

`scripts/rehearse-vault.mjs` generates ephemeral owner and heir keys, deploys a short-lived vault, deposits a tiny amount of native currency, performs real ML-DSA check-ins, schedules and cancels an owner withdrawal, starts and cancels an SLH-DSA claim, then completes a second claim. It records transaction hashes, block numbers, gas, calldata size, and the final vault balance.

Set the RPC, deployer key, SDK path, and tiny rehearsal value in `.env`. When you are ready to authorize the rehearsal, set `CONFIRM_REHEARSAL=I_UNDERSTAND`, then run:

```sh
npm run rehearse:xlayer
```

The script refuses values above `0.01 OKB`, uses ephemeral in-memory keys, and waits for the configured real-time windows. It still deploys a contract and moves native assets, so it must not be run without explicit approval.

The same flow is available as a gated Hardhat test:

Set `RUN_XLAYER_REHEARSAL=1` in `.env` when you intentionally want to enable the live test, then run:

```sh
npm run test:live
```

## Deployment status

Live precompile verification and a limited mainnet rehearsal completed in December 2026. The production vault was deployed and checked in, but it has not been exercised with claim or owner transaction scripts. Independent contract review and broader mainnet coverage remain. Never use a real owner or heir secret key in tests.
