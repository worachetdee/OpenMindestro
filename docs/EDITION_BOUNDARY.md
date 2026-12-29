# Local edition boundary

OpenMindestro serves one web workspace on IPv4 loopback. The terminal address is `http://127.0.0.1:47183`. Desktop, phone and folding-screen layouts use the same app. There is no hosted deployment target or companion process for model inference.

## Browser and server

The [Mac download](MACOS.md) displays the same build in a dedicated AppKit window. A persistent WKWebView keeps app data separate from other browsers. The Mac code handles the local server, window, menus, file dialogs, exports, printing, links and optional Apple Intelligence. Only the workspace’s main frame at the expected origin can request model status, submit a single bounded prompt or cancel it. This adds no HTTP endpoint. Navigation is restricted to the origin reported by its own child server. The terminal server still prints the address for browser use.

`apps/web/server.cjs` binds IPv4 loopback. It rejects a mismatched Host or Origin. Static routes accept only GET and HEAD without bodies. The single POST route, `/api/ai`, requires same-origin JSON, an explicit client header, a bounded body and a known provider action. It serves an explicit static file inventory, known page routes, two build checks and an optional verified model file. The server cannot read the browser's notes database. The terminal server reports a busy port. The Mac app requests an OS-assigned port on a conflict and remembers the working address. Each origin has separate browser storage.

`apps/web/app` mounts the workspace. `lib/router.ts` keeps internal navigation on the same origin. The local name, avatar, language, appearance, app visibility and keyboard preferences belong to the current app or browser profile. Other browsers and profiles start independently.

SQLite runs in a worker, using browser storage. Imported files, exports and protected backups are the transfer paths. Retain archive identifiers when changing product copy. Never activate restored work, import a provider credential or run text from a file as a command. See [Backups and file transfer](../BACKUPS.md).

## What Chat can do

- Workspace lookups use saved local data. Opening time slots, reminders, Review, Sparks and scheduling need no model. A proposed task edit carries the note version, previous value and prospective value. Approval and undo check the saved state before applying changes.
- Local text generation uses one GGUF file, the browser’s own on-device language model or Apple Intelligence in the Mac app. The editor wand selects a note. The user sends the prompt. Generated text has no write or tool authority. Saving a reply creates a separate note on request.
- Optional personal API keys let Chat use OpenAI, Claude, Grok or DeepSeek. A key lives in memory on the current page. The local server contacts a provider only when the user requests models, tests a key or sends a prompt. Attaching a note requires confirmation before provider use.
- The app has no automatic model download. The Mac image includes the optional starter that `pnpm model` prepares for source users. Only choosing it loads a copy into local workspace storage. A browser-managed model may require the user to start a download through the browser. See [Privacy and storage](../PRIVACY.md).

## Review a change

Keep identity, payment, synchronization, company-hosted inference, external automation, telemetry and remote update checks out of the application and its dependency graph. Review actual emitted files, service worker entries and browser requests. A hidden menu item cannot establish that a service has been removed. See the [audit](AUDIT_MANIFEST.md) and [checks](PUBLIC_TEST_MATRIX.md).
