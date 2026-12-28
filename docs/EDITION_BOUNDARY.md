# Local edition boundary

The product is a browser workspace at `http://127.0.0.1:47183`. Desktop, phone and folding-screen layouts use the same app. There is no hosted deployment target or companion process for model inference.

## Browser and server

`apps/web/server.cjs` binds IPv4 loopback. It rejects a mismatched Host or Origin, methods other than GET and HEAD, and requests with bodies. It serves an explicit static file inventory, known page routes, two build checks and an optional verified model file. The server cannot read the browser's notes database. A busy port is an error because changing the origin would select a different workspace.

`apps/web/app` mounts the workspace. `lib/router.ts` keeps internal navigation on the same origin. The local name, avatar, language, appearance, app visibility and keyboard preferences belong to the current browser profile. Other browsers and profiles start independently.

SQLite runs in a worker, using browser storage. Imported files, exports and protected backups are the transfer paths. Retain archive identifiers when changing product copy. Never activate restored work, import a provider credential or run text from a file as a command. See [Backups and file transfer](../BACKUPS.md).

## What Chat can do

- Workspace lookups use saved local data. Opening time slots, reminders, Review, Sparks and scheduling need no model. A proposed task edit carries the note version, previous value and prospective value. Approval and undo check the saved state before applying changes.
- Optional text generation uses one local GGUF file or the browser's own on-device language model. The editor wand selects a note. The user sends the prompt. Generated text has no write or tool authority. Saving a reply creates a separate note on request.
- The browser app has no remote model client, credential input or automatic model download. The source-only `pnpm model` command can prepare an optional starter file. A browser-managed model may require the user to start a download through the browser. See [Privacy and storage](../PRIVACY.md).

## Review a change

Keep identity, payment, synchronization, native wrappers, hosted inference, external automation, telemetry and remote update checks out of the application and its dependency graph. Review actual emitted files, service worker entries and browser requests. A hidden menu item cannot establish that a service has been removed. See the [audit](AUDIT_MANIFEST.md) and [checks](PUBLIC_TEST_MATRIX.md).
