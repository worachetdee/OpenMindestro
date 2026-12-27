# OpenMindestro extraction plan

> Historical proposal. The standalone web app follows the [current local edition design](EDITION_BOUNDARY.md).

## Objective

Produce a public, web-only, local-only edition of mindestro without exposing
private history, operational material, cloud implementation, or hosted-service
configuration.

The private repository remains the source of truth during the first release.
OpenMindestro receives reviewed snapshots through a repeatable export process.

## Product boundary

### Keep

- Next.js web application and visual system
- Browser SQLite worker, OPFS, IndexedDB snapshot mode, and migrations
- Markdown editor, wiki-links, tags, revisions, attachments, and search
- Notes, stitches, planning surfaces, templates, and import/export
- Spatial mind view and deterministic arrangement lenses
- Local embeddings and explicitly downloaded browser models
- Agents whose engines and permissions remain local
- Browser vault MCP bridge
- Internationalization and accessibility behavior

### Adapt

- Rename user-facing `mindestro` to `OpenMindestro`.
- Keep internal `mindnote` storage identifiers initially for compatibility and
  document the historical namespace.
- Replace account-aware purge with a device-only purge.
- Restrict AI and agent capability registries to local engines.
- Rewrite onboarding, settings, docs, samples, and landing copy.
- Split verification into public-core and private-product tests.
- Review all logos, screenshots, fonts, icons, samples, and model metadata.

### Exclude

- Supabase authentication, accounts, and cloud synchronization
- Cloud remotes, sessions, and vault-key transport
- Hosted API providers and bring-your-own API keys
- Billing, subscriptions, commercial tiers, and metering proxies
- Electron packaging and the Apple Foundation Models sidecar
- Vercel configuration and private deployment procedures
- Private briefs, handover notes, ledgers, research, and roadmap inspection tools

## Delivery phases

1. **Public scaffold:** license, contribution guidance, security policy, plan.
2. **Audit:** classify every path as keep, adapt, exclude, or generated; review
   dependencies, licenses, assets, secrets, personal data, and private URLs.
3. **Edition boundary:** make local capabilities explicit in the private source
   and remove unconditional cloud and hosted-provider imports from shared UI.
4. **Repeatable export:** create an allowlist-driven, history-free exporter that
   fails when excluded strings, packages, paths, or environment variables leak.
5. **Verification:** clean install, typecheck, build, public E2E suite, existing
   profile compatibility, and a network audit.
6. **Release:** publish development docs and tag `0.1.0` after clean-clone
   verification.

## Acceptance criteria

- The app builds without Supabase or hosted-provider dependencies.
- Normal use performs no account, analytics, sync, or hosted-AI request.
- Local storage, editor, mind, import/export, local AI, and local agents pass.
- Existing `mindnote`-namespace browser data remains readable.
- Two exports of one private revision are byte-identical.
- No private documentation, deployment detail, credential, or personal data is
  present in the public tree or its history.

## Maintenance model

Shared changes begin in private `staging`, pass the local-edition gate, and are
exported as a reviewed public diff. Public contributions are reviewed and
independently ported upstream when appropriate; repositories do not merge each
other's histories automatically.

## Audit checklist

- [ ] Source keep/adapt/exclude manifest
- [ ] Dependency and bundled-asset license inventory
- [ ] Brand and sample-content approval record
- [ ] Local capability registry design
- [ ] Account/cloud and hosted-provider dependency graphs
- [ ] Public E2E matrix
- [ ] Export allowlist, denylist, and secret scanning
- [ ] CI and supported Node/pnpm versions
- [ ] Initial release acceptance checklist

