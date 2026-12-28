# Privacy & storage

## Where the work lives

This app uses the origin `http://127.0.0.1:47183` in the current browser profile. Changing the browser, profile, host or port gives you a different storage area. Private windows may discard everything when closed. Anyone with access to the same unlocked profile can read its workspace.

- The SQLite worker stores notes, tasks, revisions, conversations, attachments and relationships in the browser's origin-private file system (OPFS). The pool directory is `.om-workspace-v1`. The fallback is an IndexedDB snapshot in `om-workspace-v1`.
- Site storage also holds preferences, a local name and avatar, recovery drafts, setup state and the last chosen storage backend. Live site data and draft copies are **not password protected**. A backup password protects only the downloaded backup.
- A service worker caches the app, fonts, SQLite and local inference runtimes under `om-shell-v1-…`. Losing this cache requires the local server for the next visit. **Clearing site data, resetting the browser or losing the profile can erase the workspace too.** Storage can be evicted. Keep [separate backups](BACKUPS.md).
- If persistent storage is unavailable, the app may open in temporary memory with a warning. Export before you reload or close. When site settings are blocked, basic display and keyboard choices last only for the current page. The browser may also block recovery drafts and offline caching. If the saved database cannot be opened, preserve the profile and retry after closing other tabs and checking available disk space and site permissions.

The editor autosaves. Wait for **Saved** before leaving. If a save is interrupted, check the recovery banner before typing over anything. Compare the recovered text with the saved note and keep a copy of both if unsure. Avoid editing the same note in several tabs at once. Local changes are coordinated between tabs and a conflict can require a recovery decision.

## What leaves the tab

The server listens on IPv4 loopback only. It serves static files, the read-only build checks `/api/health` and `/api/offline`, and an optional verified starter file at `/local-ai/starter.gguf`. The app never posts notes, prompts, passwords or attachments to it. Like any local web server it can see request paths, including the opaque note ID when you open a direct link. The server keeps no request log. It has no workspace database.

The app requests its own files from that address. It has no usage reporting, remote font loader, link previews or external update checks. Imported external images are not downloaded. Deliberately opening a web link leaves the app and contacts the destination. Files you import are read in the browser. Downloads go wherever your browser saves them. Keep exports out of shared folders if they contain private material.

## Organization and Chat

Suggestions use local text matches while the app is open. Pause organization or dismiss individual suggestions in Review. Reminders appear in the workspace. Closing the app stops that work.

Chat reads saved workspace records and labels local answers. Check the cited items and proposed edits before you approve them. Undo checks whether the item has changed since approval. Conversations, decisions and responses can be part of a protected backup.

## Optional local models

**Local AI** labels generated text. The model gets the current prompt and, if you attach a note, its title and Markdown. It receives no other notes, image files, earlier messages or editing tools. An answer can be inaccurate. Review it before copying or saving it. **Workspace data** labels direct lookups and proposed task changes.

The web app never contacts a model service. The inference software is part of the offline app. Weights are separate.

- The optional source command `pnpm model` contacts Hugging Face and its download servers for one fixed file. It sends no workspace data. The verified file stays beside `server.cjs`. Opening AI models checks availability on loopback with a HEAD request. **Use SmolLM2** reads the file from that local server and verifies it before use.
- **Choose GGUF file** reads the selected file directly in the browser. A file model runs in a local WebAssembly worker. IndexedDB database `om-inference-v1` keeps one model file. You can use it even when the local server is offline once the app is cached. Backups exclude model files. **Remove model** deletes the browser copy. It leaves your original file and any copy beside the server intact.
- Some browsers offer a built-in model. The browser controls availability, network access during setup and on-device storage. **Download in browser** explicitly requests its installation. Ordinary prompts require the browser to report a ready model. **Workspace tools only** turns off model use and keeps downloaded files.

Closing Chat stops an in-progress answer. Draft questions are kept in the tab’s session storage where available. The browser, its extensions and device backups have separate privacy controls.
