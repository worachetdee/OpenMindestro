# Public verification matrix

Run `pnpm verify` after installing packages and the browser test image. [Contributing](../CONTRIBUTING.md) lists the prerequisites. To repeat one group after building, use `pnpm test <group>`.

| Group | Examples checked |
| --- | --- |
| `writing` | Empty inline editor, focus, first save, title and body persistence, tags, links, Markdown, revisions, trash and restoration |
| `main` | Import and deduplication, template and file handoff, linked ideas, custom task stages, conversation activity, backup comparison and navigation |
| `storage` and `faults` | Browser persistence, fallback storage, temporary mode, interrupted writes, rejected project moves, conflicts, recovery and isolation |
| `imports` | Folders, attachment paths, filenames, repeat imports, invalid files and size limits |
| `archives` | Supported legacy archives, protected backup validation, rejected input and unchanged existing data |
| `thinking` | Local organization, Review, connections, source notes, manual Sparks, project tasks and keeping notes after removing their project. Dropdown spacing, long titles, project suggestions, wiki links, editor menus and Mind search in Chromium, WebKit and Firefox |
| `calendar` | Dates, board state across restart, overlapping events, available time and follow-up questions |
| `layout` | Desktop navigation during scans, unread indicators, pinned columns, Calendar alignment, compact keyboard and simulated hinge clearance, themes, Thai fonts, overlays and motion |
| `prefs` | First-use links to AI models and API keys, local profile, app visibility, shortcuts, languages, threading and simulated browser and Apple model APIs including unavailability, retries, cancellation and switching providers |
| `providers` | Same-origin checks, simulated model lists and replies, key testing, model choice, note confirmation, stopping, key removal, local searches in five languages, agenda routing and backup restore |
| `companion` | Anchored Chat, keyboard dismissal, narrow tool menu, editor wand, fresh note text, one explicit send and expansion without losing a draft |
| `browsers` and `offline` | Additional browser engines, service worker cache contents, startup without the server and shell replacement |

The harness checks the loopback listener, method and host restrictions and unexpected requests. The terminal server rejects port collisions. The `offline` group also tests the Mac child server with an occupied port, isolation between addresses, the active address in Settings and recovery of a saved note after rebinding. Chromium runs the full workflows. WebKit and Firefox cover selected persistence and offline journeys. Compact layouts and keyboard insets are emulated in Linux.

## Real inference

Run `pnpm model` once with internet access, then `pnpm test model`. The second command uses the checked starter file in isolated offline browsers. It verifies a real generated answer, replacement failure, cache contents, reload, a selected source note, Stop, agenda routing and removal. The ordinary API fixture in `prefs` checks consent and error handling separately. A successful example does not predict the quality or speed of every model.

## Mac distribution

Follow [Mac packaging and checks](MACOS.md). Verify the tickets on the app and image, the Finder layout, the packaged files and port fallback. Run `--workspace` on macOS 14 or later for window control positions, zoom, isolated storage, backup, API selection, the bundled model and Apple Intelligence. The Apple check exercises real inference when the system model is ready and checks the reported reason otherwise. In a separate test account, drag the app into Applications, open it offline and confirm the workspace appears in its own window. Check Dock reopening, menus, file and folder import, Save and Print dialogs, and quit with a pending edit. Confirm the browser stays closed until an external link is chosen.

## Manual review

Check the first blank note before entering text as well as a saved note. Compare typography, toolbar spacing, sidebar position, keyboard focus, dark overlays and reduced motion. Verify labels, action menus and the presence of a useful local path when no model is available. Use fictional data for recordings and bug reports.
