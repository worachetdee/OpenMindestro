# Maintaining the local web edition

The web implementation lives directly under `apps/web`. This replaces the initial extraction plan. The public repository carries the local application and its own history. It builds from public packages without another checkout.

## What belongs here

- The editor, local note library, Markdown file handoff, images, history, projects, templates, trash, recovery and protected backups.
- Mind, Review and manual Sparks with local source links.
- Tasks, goals, boards, calendar and reminders while the app is open.
- Chat with workspace answers, reviewable task edits and optional generation with an on-device model or personal API key.
- The loopback server, offline cache, keyboard and responsive layouts, translations, open fonts and icons, tests and notices.

File import and export are the bridge between workspaces. The [Mac app](MACOS.md) shows this same local web workspace in its own WebKit window. Keep the product features in the shared web app. There is no hosted edition, external connector, public profile or account system.

## Updating the app

1. Work from a clean branch of this repository. Keep independent changes reviewable. Never merge a separate product's history, release tooling, configuration, credentials or samples into this tree.
2. Review the [edition boundary](EDITION_BOUNDARY.md) and the [inventory](AUDIT_MANIFEST.md). Check changes to storage, archive compatibility, network access, licenses and all five languages. Include a migration and synthetic fixtures for any incompatible storage change.
3. Inspect both the empty and populated forms of a changed screen. Include narrow and wide layouts, compact keyboards, dark overlays and reduced motion where relevant.
4. Run the [checks](PUBLIC_TEST_MATRIX.md). Build fresh packages with the [packaging guide](EXPORT_SPEC.md). Record any remaining limitation in the pull request without uploading real workspace data.

For local development, see [Contributing](../CONTRIBUTING.md).
