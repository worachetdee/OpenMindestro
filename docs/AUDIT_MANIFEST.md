# Source and dependency audit

The executable source of truth for a portable package is `scripts/package.mjs`. It checks file types and paths and copies only reviewed classes of files. The public-tree scanner runs on a clean repository before dependency installation. The application audit runs after building.

| Content | Role and controls |
| --- | --- |
| `apps/web/app` and `components` | Browser shell, UI and local styling. Review for accessible labels, inactive service controls and external assets. |
| `apps/web/lib` and `locales` | Local logic, preferences, browser routing, file readers and language text. Review both stored identifiers and displayed text. |
| `apps/web/public` | Database worker, operations, migrations and backup validation. SQLite files are generated from the locked public dependency during the build. |
| `apps/web/lib/providers.ts` and `apps/web/providers.cjs` | Page memory, four fixed provider destinations, request validation, redirects, cancellation and error filtering. |
| `apps/web/server.cjs` | IPv4 loopback, host and origin checks against the bound port, explicit read paths and one guarded POST for API key use. |
| `apps/web/scripts` | SQLite preparation, deterministic client inventory, browser-only inference adapter and offline manifest. |
| `apps/web/fonts` and `notices` | Local WOFF2 files, SIL Open Font License texts, license inventory and runtime credits. |
| `scripts` and `tests` | Packaging, validation, optional model setup and isolated browser journeys with synthetic workspaces. |
| `scripts/macos` | AppKit window, WebKit navigation and file transfer, main-frame and origin checks for Apple Intelligence, universal Node runtime packaging, Finder layout and signed package validation. No private signing material or built images belong in Git. |
| Root and `docs` | Project metadata, lockfile, license, contribution and safety policies, verification and usage guides. |

## Checks

- `npm run test:audit` checks the public-tree scanner against synthetic fixtures. `npm run audit:public` rejects private files, generated output, model files, symlinks, unintended application targets and known private-service references. It checks text for credential patterns across the checkout, including documentation, scripts and workflows. Review the diff yourself too. Run it before installing packages or on a clean source package.
- `node scripts/audit.mjs` checks the app source, generated browser and server intermediates, pinned registry inputs, embedded script hashes, routes, offline asset hashes, WebAssembly files and license inventory. `scripts/icons.mjs` reproduces every pixel icon from the installed public SVGs.
- `pnpm verify` checks a second source package from a clean home with the existing package store. It compares the portable builds byte for byte and runs headless browser tests in containers with no external network.
- `pnpm test model` runs the optional real inference checks after the starter file has been prepared. The default test run never fetches weights.
- `pnpm test providers` exercises four simulated provider connections, including errors and key removal. It requires no internet access or provider account.
- [Mac verification](MACOS.md) checks both architectures, signed resources, the exact web build, Mac window executable, runtime permissions, optional model and included licenses. Release packaging also checks the stapled tickets and Gatekeeper assessments.

## Origins and files

The browser app reads same-origin assets. Its service worker caches the UI, fonts, SQLite and inference runtimes. It excludes prompts, user files and weights. The server exposes one optional starter file by a fixed route after checking its digest. A user-selected GGUF goes directly into the browser. The explicit setup command uses a pinned public revision and SHA-256 digest. The browser may manage its own model installation. In the Mac app, macOS manages Apple Intelligence. Each prompt goes to a new on-device session with no tools or access to the workspace database. Opening a web link deliberately leaves the local origin. Optional personal keys reach their provider through the loopback server only after an explicit request. See [Privacy & storage](../PRIVACY.md).

See [Third-party notices](../THIRD_PARTY_NOTICES.md) for the exact browser inventory. Review new formats, links, embedded assets, imported data and executable dependencies manually. Automated checks cover specific failure patterns and cannot establish all properties of arbitrary changes.
