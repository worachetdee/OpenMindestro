# Source and dependency audit

> Historical proposal. The standalone web app follows the [current local edition design](EDITION_BOUNDARY.md).

Status: first-pass audit of private `staging` at `8804a22`, with uncommitted
private work intentionally excluded from the public repository.

This manifest defines export policy. An unlisted path is excluded by default.

## Repository-level classification

| Private path | Class | Public treatment |
| --- | --- | --- |
| `apps/web/app` | Adapt | Keep web routes; rewrite metadata, public URLs, docs, landing, providers, and settings wiring. |
| `apps/web/components` | Adapt | Keep local UI; remove account/sync UI and hosted-provider controls. |
| `apps/web/lib` | Adapt | Keep local domain modules; exclude cloud/account/provider modules and add a local engine seam. |
| `apps/web/locales` | Adapt | Keep languages; remove account, cloud, paid-provider, desktop-release, and private-roadmap copy. |
| `apps/web/public` | Adapt | Keep worker and migrations; regenerate MCP artifact and review branded binaries. |
| `apps/web/scripts` | Keep | Keep deterministic asset/build scripts after path and branding review. |
| `apps/web/e2e` | Adapt | Export public-core tests only; exclude account/cloud/OAuth probes. |
| `apps/desktop` | Exclude | First release is web-only. |
| `mcp` | Adapt | Keep the browser vault snapshot server and rewrite branding/docs. |
| `_brief` | Exclude | Private product, research, account, billing, and execution material. |
| `HANDOVER.md` | Exclude | Private operational history. |
| `STATUS.md` | Exclude | Private engineering and release ledger. |
| `DECISIONS.md` | Exclude | Private product decision ledger. |
| `DESIGN.md` | Adapt | Publish a clean OpenMindestro design guide without owner/session history. |
| `CHANGELOG.md` | Exclude | Start a new public changelog at `0.1.0`. |
| `docs/ROADMAP.md` | Exclude | Replace with a public roadmap only after approval. |
| deployment files | Exclude | Vercel project data, deployment ignores, build output, certificates, and private environment files. |

## Explicit source exclusions

The following modules must not enter the public tree:

- `apps/web/lib/account.ts`
- `apps/web/lib/cloudnotes.ts`
- `apps/web/lib/cloudremote.ts`
- `apps/web/lib/cloudsync.ts`
- `apps/web/lib/supabase.ts`
- `apps/web/lib/vaultsession.ts`
- `apps/web/components/AccountModal.tsx`
- `apps/web/components/SyncRunner.tsx`
- `apps/web/components/settings/AccountSettings.tsx`
- `apps/web/locales/account.ts`
- `apps/web/e2e/account-probe.mjs`
- `apps/web/e2e/cloudsync-probe.mts`
- `apps/web/e2e/oauth-return-probe.mjs`
- `apps/web/e2e/seat-unbound-probe.mjs`
- `apps/web/lib/ai/anthropic.ts`
- `apps/web/lib/ai/providers.ts`
- `apps/web/lib/ai/apple.ts`

`vaultcrypto.ts` is provisionally excluded. Its primitives are local and
Apache-compatible, but no retained first-release feature currently needs them.

## Shared files requiring adaptation

| File | Coupling to remove |
| --- | --- |
| `app/providers.tsx` | Unconditional `SyncRunner` import and mount. |
| `components/ProfileMenu.tsx` | Account hooks, identity state, modal, and account settings link. |
| `components/SettingsView.tsx` | Account section; static account imports; hosted API sections; Electron credit. |
| `components/settings/StorageSettings.tsx` | Cloud-aware purge import; replace with device-only corpus purge. |
| `components/settings/AiSettings.tsx` | Provider keys, provider pins, API gate, Apple catalogue behavior. |
| `lib/ai/engine.ts` | Static provider imports and API routing; compile a genuinely local graph. |
| `lib/ai/config.ts` | Remove `api` and reserved `mind` choices; make every retained pass built-in. |
| `lib/ai/builtin.ts` | Remove Apple sidecar probing while retaining browser WebLLM. |
| `lib/agents.ts` | Remove provider/model pins and internet capability from public creation/runtime UI. |
| `components/AgentSpace.tsx` | Remove network capability presentation and API engine paths. |
| `components/AgentsView.tsx` | Remove provider/model controls and unavailable remote-skill claims. |
| `components/ChatView.tsx` | Local engine only; retain corpus retrieval and citations. |
| `components/EngineChip.tsx` | Show the selected local model only. |
| `components/WandDrawer.tsx` | Remove API-specific capacity and provider presentation. |
| `lib/refine.ts` | Retain local prompt/diff behavior; remove provider-specific branching. |
| `app/layout.tsx` | OpenMindestro metadata and removal of desktop shell boot behavior. |
| `app/manifest.ts` | OpenMindestro install name and public identity. |
| `app/robots.ts`, `app/sitemap.ts` | Point to the eventual OpenMindestro public site or omit until one exists. |
| `app/landing`, `app/docs` | Rewrite claims and remove hosted, account, desktop, and private-site references. |
| `lib/roadmap.ts` | Exclude private release history; replace sampler roadmap content. |
| `lib/sampler.ts` | Remove account/sync and desktop tutorial notes. |
| `lib/version.ts` | Begin independent public versioning at `0.1.0`. |
| `lib/db/client.ts` | Remove Electron transport while preserving worker recovery and storage modes. |
| `components/settings/McpSettings.tsx` | Snapshot MCP only; remove Electron installer/status UI. |
| `lib/mcp.ts` | Retain portable snapshot configuration, rename generated server. |

## Network review

Forbidden production endpoints and integrations:

- `api.anthropic.com`
- `api.openai.com`
- `api.x.ai`
- `api.deepseek.com`
- all `NEXT_PUBLIC_SUPABASE_*` variables
- Supabase auth, database, and RPC calls

Allowed or separately gated network activity:

- Model downloads initiated by the user through WebLLM or Transformers.js.
- Font files bundled by Next.js at build time, subject to clean-build review.
- External documentation links opened by an explicit user click.

OpenStreetMap tiles are currently fetched by the optional Travel surface. This
conflicts with a literal offline-only claim. The first release must either
exclude Travel, require explicit activation with clear network copy, or replace
the tile layer. Default decision: exclude Travel from `0.1.0`.

The development-only `/api/dev-log` request is same-origin and disabled in
production. It may remain only if its development gate is covered by a test;
otherwise exclude it for a smaller public surface.

## Direct dependency audit

License values below come from the installed packages' own metadata.

| Dependency group | License | Decision |
| --- | --- | --- |
| Next.js, React, React DOM | MIT | Keep |
| TipTap packages | MIT | Keep |
| `tiptap-markdown` | MIT | Keep |
| SQLite WASM | Apache-2.0 | Keep |
| WebLLM | Apache-2.0 | Keep |
| Transformers.js | Apache-2.0 | Keep |
| Tailwind CSS | MIT | Keep |
| pixelarticons | MIT | Keep; retain attribution and generated-source note |
| TypeScript | Apache-2.0 | Keep as development dependency |
| Supabase JS | MIT | Remove because the feature is excluded |

Before release, generate a complete transitive license report and add a NOTICE
file for shipped attributions. This table is not yet the final legal inventory.

## Asset audit

The owner approved keeping the current design while changing the public name to
OpenMindestro. The following assets still require a redistribution record before
export:

- App icon and logo source
- Generated raster icons and desktop-derived icon source
- Open Graph and landing screenshots
- Sample and template content
- Google/Next font configuration
- Generated pixel-icon table

Desktop `.icns` and desktop mark assets are excluded regardless of ownership.

## Secret and private-data controls

The private checkout contains an ignored `apps/web/.env.local`. It must never be
read by the exporter and must never be copied. The checkout also contains build
and deployment state such as `.next*` and `.vercel`.

Therefore the export algorithm must:

1. Begin from an empty staging directory.
2. Copy only paths present in a reviewed allowlist.
3. Never traverse ignored or untracked private-source files.
4. Reject `.env*`, `.vercel`, build output, certificates, and private docs.
5. Scan output for Supabase variables, hosted endpoints, personal email, private
   repository URLs, deployment commands, and owner/session language.
6. Compare two generated trees for determinism before publishing.

## Compatibility decision

OpenMindestro will retain the internal `mindnote` database, Web Lock,
BroadcastChannel, event, and localStorage namespaces for the first release.
Only visible product copy changes. Renaming the namespace would break existing
local profiles and is deferred until a tested migration exists.

