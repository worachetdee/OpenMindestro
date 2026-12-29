# Packaging the local edition

For user notes and recovery files see [Backups and file transfer](../BACKUPS.md). The commands here package the program itself.

## Portable source and web folders

Use Node.js 22 and pnpm 10.29.2 from the repository root. Install from the frozen lockfile and run `pnpm verify` as described in [Contributing](../CONTRIBUTING.md). Use new output directories outside the project.

```sh
node scripts/package.mjs source ../source-copy
node scripts/audit-public-tree.mjs ../source-copy
node scripts/package.mjs web ../web-copy
```

The source package contains the project manifests, scripts, tests, documentation, repository safety files, web code, fonts, usage notices and license. It can be built independently. The web package contains `server.cjs`, `providers.cjs`, the offline inventory, emitted assets and service worker, usage and storage documentation, notices and license. Start that copy with `node server.cjs` from the web directory.

Both packages include the README and its screenshots of a fictional workspace. The screenshots stay outside the web app's offline cache.

The packager validates each source path, rejects symlink traversal and unexpected files in selected directories, checks every copied file against its original and prints an inventory hash. For the runnable package it selects the build's explicit file list. It never recursively copies the working directory or local dependencies.

### Exclusions from both portable folders

- Git history, local credentials, environment files, device configuration and user data
- Model weights, provider SDKs and deployment files
- Developer dependencies, caches, raw framework intermediates and unreviewed static paths
- Private captures, local reports and handoff materials

## Mac disk image

The [Mac packaging guide](MACOS.md) covers the optional universal DMG. It adds a Mac window with a persistent WebKit view, Node.js runtime, its license and the verified SmolLM2 starter to the same web build. No separate web frontend is built. Never add a signed image, signing key, Keychain profile or notarization log to the source package.

## Verification and failure handling

Verify a fresh source copy, start the terminal server on its default address and test an empty profile with a synthetic note. Confirm persistence after restarting at that address and access after the cached shell goes offline. Record the build identifier, command outcomes and package checksums. A missing required file, unreviewed dependency, unexpected connection or mismatch between the two portable builds needs investigation before distribution. Fix the input and rerun from a new destination.
