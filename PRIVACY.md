# Privacy & storage

## Where the work lives

The Mac app uses its own persistent WebKit storage. Your browser has a separate profile, even at the same address. The terminal server uses `http://127.0.0.1:47183`. The Mac app can use another loopback port when its preferred port is busy. Changing the app, browser profile, host or port opens separate storage. Private windows may discard everything when closed. Anyone with access to the same unlocked profile can read its workspace.

- The SQLite worker stores notes, tasks, revisions, conversations, attachments and relationships in WebKit’s or the browser’s origin-private file system (OPFS). The pool directory is `.om-workspace-v1`. The fallback is an IndexedDB snapshot in `om-workspace-v1`.
- Site storage also holds preferences, a local name and avatar, recovery drafts, setup state and the last chosen storage backend. Live site data and draft copies are **not password protected**. A backup password protects only the downloaded backup.
- The Mac app loads its bundled files on each launch. In a browser, a service worker caches the app, fonts, SQLite and local inference runtimes under `om-shell-v1-…`. Losing this cache requires the local server for the next visit. **Clearing site data, resetting the browser or losing the profile can erase the workspace too.** Storage can be evicted. Keep [separate backups](BACKUPS.md).
- If persistent storage is unavailable, the app may open in temporary memory with a warning. Export before you reload or close. When site settings are blocked, basic display and keyboard choices last only for the current page. The browser may also block recovery drafts and offline caching. If the saved database cannot be opened, preserve the profile and retry after closing other tabs and checking available disk space and site permissions.

The editor autosaves. Wait for **Saved** before leaving. If a save is interrupted, check the recovery banner before typing over anything. Compare the recovered text with the saved note and keep a copy of both if unsure. Avoid editing the same note in several tabs at once. Local changes are coordinated between tabs and a conflict can require a recovery decision.

## What leaves the workspace

The creator links in **Settings → Help & about** and the Mac menu open LinkedIn, X or GitHub in your browser when you choose a profile. The app loads no content from these sites and sends no workspace data to them.

The Mac app starts its own local server and loads only the address reported by that server. It keeps up to five recent port numbers in macOS preferences. Choosing **OpenMindestro → Address on Next Launch** changes the preference for the next session. Closing the window keeps the workspace and any active keys in memory. **Quit OpenMindestro** ends the session and its server. Browser data stays in the original browser profile.

The server listens on IPv4 loopback only. It serves static files, the read-only build checks `/api/health` and `/api/offline`, and an optional verified starter file at `/local-ai/starter.gguf`. With local models or workspace tools, the app processes prompts and notes on this device. The optional personal API key feature uses the separate request described below. Like any local web server it can see request paths, including the opaque note ID when you open a direct link. The server keeps no request log. It has no workspace database.

The app requests its own files from that address. It has no usage reporting, remote font loader, link previews or external update checks. Imported external images are not downloaded. Deliberately opening a web link leaves the app and contacts the destination. The Mac app uses system file dialogs to open files or folders you choose and to save exports. Browser downloads use your browser’s settings. Keep exports out of shared folders if they contain private material.

## Organization and Chat

Suggestions use local text matches while the app is open. Pause organization or dismiss individual suggestions in Review. Reminders appear in the workspace. Closing the app stops that work.

Chat reads saved workspace records and labels local answers. Check the cited items and proposed edits before you approve them. Undo checks whether the item has changed since approval. Conversations, decisions and responses can be part of a protected backup.

## Optional local models

**Local AI** labels locally generated text. The model gets the current prompt and, if you attach a note, its title and Markdown. It receives no other notes, image files, earlier messages or editing tools. An answer can be inaccurate. Review it before copying or saving it. **Workspace data** labels direct lookups and proposed task changes.

Local models run without a provider. The inference software is part of the offline app. Model files are separate from the offline page cache.

- **Use Apple Intelligence** in the Mac app selects Apple’s on-device model through the Foundation Models framework. Each request starts a new session with the current message and any one note you attach. The model has no tools or access to the rest of the workspace. If it is unavailable, Chat displays the reason. There is no automatic switch to a provider. macOS manages the system model separately from your workspace.
- The Mac disk image includes a verified 105 MB SmolLM2 starter. It remains inactive until you choose **Use SmolLM2**. This selection reads the file from the local server without contacting a model host.

- The optional source command `pnpm model` contacts Hugging Face and its download servers for one fixed file. It sends no workspace data. The verified file stays beside `server.cjs`. Opening AI models checks availability on loopback with a HEAD request. **Use SmolLM2** reads the file from that local server and verifies it before use.
- **Choose GGUF file** reads the selected file directly in the browser. A file model runs in a local WebAssembly worker. IndexedDB database `om-inference-v1` keeps one model file. You can use it even when the local server is offline once the app is cached. Backups exclude model files. **Remove model** deletes the browser copy. It leaves your original file and any copy beside the server intact.
- Some browsers offer a built-in model. The browser controls availability, network access during setup and on-device storage. **Download in browser** explicitly requests its installation. Ordinary prompts require the browser to report a ready model. **Workspace tools only** turns off model use and keeps downloaded files.

Closing Chat stops an in-progress answer. Draft questions are kept in the tab’s session storage where available. The browser, its extensions and device backups have separate privacy controls.

## Personal API keys

- **Settings → API keys** is optional. Enter only your own key, using a trusted copy of the app, browser profile and local server. The app keeps keys in page memory. Reload, close the browser tab, quit the Mac app or use **Clear key** to drop the key. Other tabs do not inherit it. A disabled key remains in memory. The app never writes keys to storage, URLs, the offline cache, logs or backups.
- **Use API key** selects a provider without contacting it. **Refresh models** requests its list. **Test key** sends a fixed short message. A test or generation can cost money. The selected provider handles requests under its own terms and retention rules.
- For these requests the page posts the key and request to `/api/ai` on the same loopback server. It forwards the request over HTTPS to the selected provider (OpenAI, Anthropic for Claude, Grok or DeepSeek). It does not store the request or accept custom destinations. The local server and the page must both be trusted. Extensions, developer tools and other software on the device may see the key. Never share a network capture with a real key in it.
- For an AI reply the provider receives the current message. When a note is attached, review its title and text before confirming. The full Markdown can include sensitive links. The app does not send the rest of the workspace, previous messages or separate image files. Workspace tools and recognized agenda queries without attachments use local data. **Use local** switches back to the previous on-device choice.
- Canceling a running request cannot retract data already sent or guarantee a refund. Errors keep the draft available and never send it to a different provider. Replies show their provider in Chat. The conversation, including any note text repeated in a reply, can appear in backups.
