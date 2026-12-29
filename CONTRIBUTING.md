# Contributing locally

Use Node.js 22, pnpm 10.29.2, Bash and the public npm registry. Run commands from the source root. No private environment file is needed.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

`pnpm dev` rebuilds the static app and runs the loopback server. Open [http://127.0.0.1:47183](http://127.0.0.1:47183) manually. Stop it with Ctrl+C before a rebuild. There is no hot reload. Close older tabs once the new offline build is ready. Use a separate browser profile for test data.

## Verify a change

`pnpm typecheck` checks the web workspace. `pnpm build` prepares SQLite, exports the Next.js site, inventories its client modules and hashes the offline shell. After a build, `node scripts/audit.mjs` checks the dependency inventory, allowed sources and routes, generated files, storage names, notices, content policy hashes and service worker.

Browser tests use a running local Docker engine with a Unix socket and a public Linux Playwright image. Pull the pinned image for your arm64 or amd64 machine once.

```sh
docker pull "$(bash scripts/test.sh --image)"
```

With the dependencies and image present, run

```sh
pnpm verify
```

This checks types, builds, audits and exercises the web package. It then copies the allowlisted source into a fresh directory, installs from the local pnpm store with a frozen lockfile and an empty home, and repeats the checks. The two packaged web builds must match byte for byte in this environment. The build ID uses the source and dependency inputs, so rebuilding the same app avoids an unnecessary offline update. Chromium, Firefox and WebKit run headlessly with no host mounts, display or external network. Each sees only the web package, fabricated fixtures, test code and test libraries. It checks attempted requests, including worker requests, and monitors server connections.

For a quick end-to-end check after building, use `pnpm test main`. It covers writing, restart, offline access, import, planning, local Chat and a backup round trip. Run `pnpm test` for all standard groups. See the [test matrix](docs/PUBLIC_TEST_MATRIX.md) for individual commands. The browser tests use stand-ins for browser models, Apple Intelligence and personal API keys. The optional Mac workspace check runs Apple Intelligence when available. The provider suite intercepts the local server’s outbound calls with synthetic fixtures. Never supply a real key. No model is required. Responsive tests simulate viewports and keyboard geometry.

The **Public safety** workflow checks pull requests and pushes to `main`. It scans the checkout before installation, installs the frozen dependencies, checks types, builds and audits the web package, then runs the standard browser groups with networking disabled. The second build from a clean source package and the optional real model run remain local checks.

To exercise actual local inference, run `pnpm model` explicitly once, then `pnpm test model`. The test copies only the verified starter to its offline container. It runs Chromium, WebKit and Firefox on CPU. `pnpm model --check` only checks the existing file.

On a fresh checkout before installing dependencies, `npm run test:audit` tests the public-tree scanner and `npm run audit:public` checks the tree. You can also run the scanner on a clean copy with `node scripts/audit-public-tree.mjs ../source-copy`. See the [test matrix](docs/PUBLIC_TEST_MATRIX.md) and [source audit](docs/AUDIT_MANIFEST.md).

## Where to change things

- `apps/web/app` and `components` hold the shell, editor, navigation, dialogs and settings. Keep controls keyboard-accessible and check all five languages, compact layouts, folding screens, dark overlays and reduced motion.
- Use `SelectControl` for fixed choices and `SuggestionField` for editable suggestions from `components/ui/FormField`. Anchor menus with `ui/Popout`, group their rows with `MENU.group` and use `BTN.actionRow` or the shared menu buttons. Check long labels, keyboard focus and dismissal inside dialogs.
- `apps/web/lib` contains the local store, autosave, import planning, suggestions, agenda answers and browser routing. `apps/web/public` contains the database worker, operations, migrations and restore validation. Test upgrades and failures using fictional data in disposable profiles.
- `apps/web/server.cjs` serves the production and development builds. Keep the terminal port stable. The Mac app may request a free port on a bind conflict. Validate Host and Origin against the actual loopback listener and keep the request allowlist. The worker and server must agree about routes. Only explicit provider requests may POST to `/api/ai`. Keep destination checks, note confirmation, key handling, cancellation and offline behavior covered by tests.
- Update `scripts/icons.mjs` to select an icon from the public package. Regenerate with `node scripts/icons.mjs --write`. The audit checks every path against the installed SVGs.
- Update the tests alongside behavior. When browser packages change, review the inventory and notices before running `node scripts/notices.mjs --write` after a build. Include the relevant full license texts.

To inspect exactly what would be included locally, run `node scripts/package.mjs source ../source-copy` or, after building, `node scripts/package.mjs web ../web-copy`. Choose new destination directories. The web copy starts with `node server.cjs`.

For the optional Mac disk image, see [Mac packaging and checks](docs/MACOS.md). The Mac app opens the same local build in a WebKit window. The regular web build and tests require no Mac tools, Apple account or signing credentials.

Keep examples fictional and omit local profiles, captured data, secrets and generated files from contributions. By submitting a contribution, you agree to license it under Apache-2.0.
