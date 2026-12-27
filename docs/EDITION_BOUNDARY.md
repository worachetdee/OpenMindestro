# How the local edition works

OpenMindestro is an independent implementation of a small set of Mindestro
1.1 workflows. The earlier extraction proposals are historical. This app
does not load the original product, use its storage identifiers or require
access to any other repository.

## Request and data flow

1. [server.js](../server.js) binds to IPv4 loopback. It accepts GET and HEAD
   for the static client only, checks the host and sends a content security
   policy that blocks connections and third-party resources.
2. [app.js](../apps/web/app.js) opens the browser database. On first use it
   inserts seven fictional examples. An empty saved workspace remains empty.
   Local storage holds the theme, panel preference and last note ID.
3. [model.js](../apps/web/model.js) derives search results and relationships
   from the current notes. Titles are unique even in Trash. Links compare
   trimmed, case-insensitive NFC text. The map displays explicit wiki-links.
   Historical text is kept as written when a target changes name.
4. [views.js](../apps/web/views.js) builds the interface.
   [markdown.js](../apps/web/markdown.js) escapes user input and renders a
   Markdown subset. The icons and pixel landscapes are drawn locally.
5. [store.js](../apps/web/store.js) keeps a versioned snapshot in the
   `openmindestro-web` IndexedDB database. Writes check the last known revision
   and save the entire snapshot in one read/write transaction. A stale tab
   reports a conflict. There is no automatic merging. App storage is shared
   by all software served at the same origin, so reserve that port for this app.
6. [files.js](../apps/web/files.js) reads only files selected in the browser.
   JSON restore validates records and waits for confirmation. Markdown ZIPs
   contain stored UTF-8 entries with safe filenames. Filenames can change
   for long titles, collisions and filesystem punctuation.

## Scope

The server has no data API. The app includes no authentication, sync,
billing, network collaboration, agents, providers, telemetry, installers or
background services. The app and its sample data are self-contained. The
only development package is Playwright, used by the browser checks.

This edition prioritizes portability for small text notebooks. Search and
graph construction scan notes in memory. Browser storage quotas apply.
Use JSON backups for recovery. Markdown is the exchange format for other
editors. A full Mindestro database or backup cannot be opened directly.
