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

## Set up the pinned PQ SDK

The SDK package is currently consumed from a local checkout rather than npm. Clone and pin it:

```sh
git clone https://github.com/okx/xlayer-sdk.git
cd xlayer-sdk
git checkout 82c58dda7632e152fcd47093e54093a62cacabfe
cd pqc/js
npm ci --omit=dev
```

Return to the Heirloom repository for commands below. Set `XLAYER_PQC_JS_DIR` to the SDK checkout's `pqc/js` directory. The signer checks the checkout's Git commit and refuses a different revision.

```sh
export XLAYER_PQC_JS_DIR=/path/to/xlayer-sdk/pqc/js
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

The probe requires an RPC endpoint for X Layer mainnet (chain ID `196`). It generates ephemeral keys, verifies signatures locally, and checks that both precompiles accept valid signatures and reject altered messages:

```sh
X_LAYER_RPC_URL=<mainnet-rpc-url> \
XLAYER_PQC_JS_DIR=/path/to/xlayer-sdk/pqc/js \
node scripts/probe-precompiles.mjs
```

Do not put a private-key-bearing RPC URL in shell history or shared logs. The probe does not deploy contracts or move assets.

## Deployment status

Live precompile verification completed successfully on December 30, 2026. There is still no deployment script or production deployment procedure. Hardhat is configured with an X Layer network entry, but deployment should wait for reviewed deployment parameters, a deployed-contract rehearsal, a tested runbook, and independent contract review. Never use a real owner or heir secret key in tests.
