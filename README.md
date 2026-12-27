# OpenMindestro

A small, local web notebook for writing, connecting ideas and tracking tasks.
It takes the Notes, Mind, Tasks and Sparks workflows from Mindestro 1.1 and
implements them in browser JavaScript. You can read the entire app in
[apps/web](apps/web).

![OpenMindestro showing a garden journal, its links and a map of seven notes](docs/workspace.png)

## Run your own copy

Use **Node.js 22 or newer**. Fork this repository, clone your fork, then run
these commands from its directory.

```sh
npm start
```

Open **[http://127.0.0.1:4317](http://127.0.0.1:4317)**. Leave the terminal
running while you work. Stop it with Ctrl+C. Run the same command to return
to your notes.

You can also download the source as a ZIP, extract it and run `node server.js`
in that directory. There is no build step, runtime dependency install,
account, model download or API key. The app works without internet access.

## Try it

1. Follow **Moonflowers** in the example garden journal. Open **Mind** and
   select a star to jump to another note. Drag the map to pan.
2. Choose **New note**, give it a title and press Enter. Type `[[` in the
   body to find another note. A link to a new title creates the note when
   you follow it. Renaming a note updates its incoming links.
3. Choose **Task** in the editor to put that same note on the board.
   Pick an optional due date. A date stays current through the local day.
4. In **Sparks**, pick two notes and write your own connection. **Save as
   note** creates a draft with links to both sources.
5. To start fresh, choose **Import & export → Move unedited examples to
   Trash**. You can restore them from Trash.

Use **Ctrl/⌘ K** to search titles, text, tags and projects. **Alt/Option N**
creates a note. **Ctrl/⌘ B** and **Ctrl/⌘ I** wrap selected text. **Escape**
or **Ctrl/⌘ Enter** finishes editing. The note menu offers pinning, Markdown
download, up to ten previous text versions and Trash.

The reader handles headings, lists, checkboxes, quotes, emphasis, code,
`#tags` and `[[wiki-links]]`. It displays raw HTML, images and external URLs
as text. The source stays editable as Markdown.

## Where your notes live

The browser stores the workspace in **IndexedDB** for this exact address.
The Node server only serves the app. Notes are never written into the Git
checkout. Different browsers, profiles, hosts and ports have separate data.
If you need another port, set the `PORT` environment variable and use that
port consistently.

**Keep backups.** Clearing site data, using private browsing or losing the
browser profile can erase your workspace. Anyone with access to your
unlocked browser profile can read the notes. Files and backups are plain
text. Use one editing tab at a time. If another tab has saved changes,
download the unsaved copy before reloading.

| In Import & export | Result |
| --- | --- |
| Import files | Review UTF-8 `.md`, `.markdown` and `.txt` files. Filenames become titles. Skip repeated headings and duplicate titles, including titles in Trash. |
| Back up workspace | Download JSON with all notes, projects, tasks, dates, pins, covers, versions and trash. |
| Import files → select backup | Review the note count and confirm replacement of the current workspace. Only OpenMindestro version 1 JSON is supported. |
| Export Markdown | Download a ZIP of active notes. Extract it before importing individual files. Use JSON to preserve metadata and history. |

This edition is designed for small text collections. It saves a complete
workspace snapshot at a time. There is no sync, hosted service, analytics,
AI, native shell, attachment storage or direct access to other Mindestro
databases. To move writing between editions, use Markdown files.

## Develop

Edit the files in [apps/web](apps/web) and reload the page. Run `npm test`
for the core tests and public-tree audit. Playwright is only needed for
the [optional browser checks](CONTRIBUTING.md).

[How the app works](docs/EDITION_BOUNDARY.md) · [Verification](docs/PUBLIC_TEST_MATRIX.md) ·
[Security](SECURITY.md) · [Apache License 2.0](LICENSE)
