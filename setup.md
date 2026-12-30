# Setup

## Requirements

- Node.js 20.19 or newer for the pinned PQ JavaScript SDK.
- npm.
- Git.
- An X Layer mainnet RPC endpoint only for the live precompile probe. Keep RPC credentials out of source control.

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

Live precompile verification completed successfully on December 30, 2026. Deployment and rehearsal scripts now exist, but no production deployment or live vault rehearsal has been performed. Deployment should wait for reviewed parameters, an approved rehearsal, a tested runbook, and independent contract review. Never use a real owner or heir secret key in tests.
