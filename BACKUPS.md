# Backups & file transfer

## Make a recovery copy

1. Finish editing in all tabs. Wait for **Saved** and check any recovery banner.
2. Open **Settings → Data & recovery → Create backup**.
3. Enter and repeat a unique password of 12–256 characters. Choose **Download protected backup**.
4. In the Mac app, choose a destination in the Save dialog. In a browser, check your downloads. Confirm the `.om-backup` file exists. Keep a separate copy and keep the password separately. A lost password cannot be reset.
5. Before removing the original data, test the backup in an empty workspace and check representative notes, images, links and dates.

A protected copy contains the saved workspace, including trashed items, retained history, stored images, folders, tasks, board columns, events, note links, Spark sources, Mind positions, pins, import receipts, tutorial records and Chat activity, including replies and their provider labels. It excludes unsaved drafts, browser preferences, name and avatar, downloaded model files, model preferences, API keys and the app's offline cache. Images can be retained after a note is permanently deleted so that remaining references and revisions can still work. Treat the whole file as sensitive.

The file uses compact JWE with PBES2-HS512+A256KW and A256GCM. The size limit is **64 MiB for the encoded file**, including protection and attachment encoding. If export exceeds that limit, keep the original profile intact and export readable Markdown copies. A Markdown copy cannot recover the entire database.

## Restore into an empty workspace

The Mac app and your browser each have their own storage, even at the same address. To move from v0.1.0, create the backup in your original browser profile and open the new Mac app. To move back, create the backup on Mac and open a fresh regular browser profile.

Choose **Restore backup** on first use, or open **Settings → Data & recovery**. Select your file, enter its password if protected and choose **Review backup**. Check the item counts and any compatibility warning before confirming. A restore requires an empty workspace, including Trash. Keep the original workspace and the backup until you have checked the result.

The reader supports version 1 OpenMindestro backups (workspace schema 1) and selected legacy version 1 `mindestro-backup` / `mindestro-vault` archives (schemas 23 and 24, plain or compatible password-protected JWE). Legacy conversion keeps supported note, task, attachment, revision, calendar, link, folder, layout and board data. Some tables and metadata are omitted. Supported assignment descriptions become inert notes in **Paused work**. No permission or queued action runs. Read the preview before proceeding.

A wrong password, invalid checksum, incompatible schema or invalid relationship stops the restore. Check the file and password or try a previous copy. Restore validates the contents and applies its writes in a transaction. It never merges two databases. To add selected notes to an existing workspace, use file import.

## Move individual notes

- Choose **Export Markdown** for a ZIP of active notes, folder paths and referenced local images. A single note can be downloaded as Markdown or, with attachments, a ZIP. In the editor, open all tools for printing and a text-only copy. On narrow screens, look under **More for this note**. Exported files are **unencrypted**. When a filename has to change for compatibility or to avoid a duplicate, the Markdown header keeps the original title or project name. Spark sources are included as readable wiki links. Use a protected backup to preserve the full task schedule, custom columns, relationships, conversations, Trash and revision history.
- Extract a ZIP first. Select the containing folder to keep relative image paths. Import reads `.md`, `.markdown`, `.txt`, `.htm` and `.html` files. PNG, JPEG, GIF, WebP, SVG and AVIF images can accompany notes. An external image URL is never fetched during import.
- Keep each batch within 1,000 files, 200 notes and 32 MiB total. Each note has a 2 MiB limit and each image a 5 MiB limit. Preview skipped files and warnings before importing. Larger selections run in batches. Completed batches stay saved if you stop. Repeating the same unchanged selection skips previously imported notes.
- Missing images and unreadable files appear in the import report. Download the last report from **Settings → Data & recovery** before reloading or closing the tab. The unencrypted report can include filenames, image paths and local note IDs.

## Recover recent work

Use note history to inspect and restore an earlier saved version. Use **Trash** to return a deleted note. Permanent deletion removes that note and its history. If the browser offers a recovery draft after a crash or conflict, inspect it before discarding it. If storage is temporary, save a copy to disk while the tab is still open.
