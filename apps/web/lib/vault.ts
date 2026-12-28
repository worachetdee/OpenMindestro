import { saveToDevice } from "@/lib/device-file";
import { stripColLines } from "@/lib/coltype";
import { extFor, listAttachments, mimeForExt, isImageMime } from "@/lib/attachments";
import { findAllByTitles, listCorpus, normFolder, type NoteKind, type TaskStatus } from "@/lib/corpus";
import { exportPaths } from "./export-paths";
import { zipStore } from "@/lib/zip";
import { exec, execBatch } from "@/lib/db/client";
import {
  buildImportPlan,
  ImportCapacityError,
  IMPORT_LIMITS,
  importReceiptKey,
  normalizeImportFilePath,
  pickedImportPath,
  prepareImportAsset,
  rewriteImportImages,
  type ImportAsset,
  type ImportWarning,
} from "@/lib/importplan";
import { discoverImportFiles, IMPORT_NOTE_EXTENSION, readImportText } from "@/lib/importsource";
async function exportFiles(only?: string) {
  const corpus = await listCorpus("");
  const rows = only ? corpus.filter((n) => n.id === only) : corpus;
  if (only && !rows.length) throw Error("This note is no longer available.");
  const refs = await exec<{ note_id: string; source_id: string }>(
    "SELECT note_id,source_id FROM source_links ORDER BY rowid",
  );
  const names = new Map(corpus.map((r) => [r.id, r.title]));
  const sources = new Map<string, string[]>();
  for (const r of refs) {
    const title = names.get(r.source_id);
    if (!title) continue;
    const group = sources.get(r.note_id) ?? [];
    group.push("[[" + title.replace(/[\[\]\r\n]/g, " ") + "]]");
    sources.set(r.note_id, group);
  }
  const encoder = new TextEncoder();
  const paths = exportPaths();
  const files: {
    name: string;
    data: Uint8Array;
    modifiedAt?: number;
  }[] = [];
  const kept = new Set(
    rows.flatMap((n) =>
      Array.from(n.content_md.matchAll(/attachment:\/\/([A-Za-z0-9_-]+)/g), (m) => m[1]),
    ),
  );
  const assets = kept.size ? (await listAttachments()).filter((a) => kept.has(a.id)) : [];
  const assetPaths = new Map(assets.map((a) => [a.id, paths.asset(a.id, extFor(a.mime))]));
  for (const a of assets) {
    files.push({
      name: assetPaths.get(a.id)!,
      data: a.bytes,
      modifiedAt: a.created_at,
    });
  }
  const outbound = (md: string, notePath: string) =>
    stripColLines(md).replace(/attachment:\/\/([A-Za-z0-9_-]+)/g, (whole, id: string) =>
      assetPaths.has(id)
        ? `${"../".repeat(notePath.split("/").length - 1)}${encodeURI(assetPaths.get(id)!)}`
        : whole,
    );
  for (const row of rows) {
    const { name, fields: front } = paths.note(row.title, only ? null : normFolder(row.folder ?? ""));
    if (row.kind === "task") {
      front.push("kind: task", `status: ${row.task_status ?? "open"}`);
      if (row.is_goal === 1) front.push("goal: true");
    }
    front.push(`created: ${new Date(row.created_at).toISOString()}`);
    front.push(`updated: ${new Date(row.updated_at).toISOString()}`);
    const frontmatter = `---\n${front.join("\n")}\n---\n\n`;
    files.push({
      name,
      data: encoder.encode(
        frontmatter +
          outbound(row.content_md, name) +
          (sources.has(row.id) ? "\n\nSources · " + sources.get(row.id)!.join(" · ") : ""),
      ),
      modifiedAt: row.updated_at,
    });
  }
  return files;
}
export async function exportVault() {
  return zipStore(await exportFiles());
}
export async function downloadNote(id: string) {
  const entries = await exportFiles(id);
  const main = entries.at(-1)!;
  if (entries.length > 1) return saveToDevice(zipStore(entries), main.name.replace(/\.md$/, ".zip"));
  return saveToDevice(
    new Blob([main.data as Uint8Array<ArrayBuffer>], { type: "text/markdown;charset=utf-8" }),
    main.name,
  );
}
export async function downloadVault(): Promise<boolean> {
  const blob = await exportVault();
  return saveToDevice(blob, `openmindestro-${new Date().toISOString().slice(0, 10)}.zip`);
}
const CREATED_KEYS = ["created", "created_at", "created-at", "createdat", "date"];
const UPDATED_KEYS = ["updated", "updated_at", "updated-at", "modified", "last-modified", "lastmod"];
function dateFrom(fields: Map<string, string>, keys: string[]): number | null {
  for (const key of keys) {
    const raw = fields.get(key);
    if (!raw) continue;
    const at = Date.parse(raw);
    if (Number.isFinite(at)) return at;
  }
  return null;
}
const TAKEN = IMPORT_NOTE_EXTENSION;
const IS_HTML = /\.html?$/i;
export interface ImportResult {
  imported: number;
  ids: string[];
  skipped: number;
  conflicts: number;
  warnings?: ImportWarning[];
  report?: {
    sourcePath: string;
    noteId: string;
    outcome: "imported" | "already-imported";
  }[];
  unreadable?: string[];
  ignored?: number;
  notSelected?: number;
}
export type ImportSource =
  | "files"
  | "folder"
  | "apple-notes"
  | "obsidian-logseq"
  | "notion-keep-evernote";
export type ImportDuplicate = "new" | "exact" | "changed" | "repair";
export interface ImportPreviewItem {
  key: string;
  externalId: string;
  sourcePath: string;
  legacySourcePath?: string;
  legacyFolder?: string | null;
  legacyTexts?: {
    markdown: string;
    kind: NoteKind;
    status: TaskStatus | null;
    isGoal: boolean;
    repair?: boolean;
  }[];
  title: string;
  markdown: string;
  folder: string | null;
  kind: NoteKind;
  status: TaskStatus | null;
  isGoal?: boolean;
  created: number | null;
  updated: number | null;
  format: "markdown" | "text" | "html";
  duplicate: ImportDuplicate;
}
export interface ImportAnalysis {
  source: ImportSource;
  items: ImportPreviewItem[];
  attachments: File[];
  ignored: number;
  unreadable: string[];
  warnings?: ImportWarning[];
}
const preparedAssets = new WeakMap<ImportAnalysis, ImportAsset[]>();
async function readImportAssets(files: File[], signal?: AbortSignal): Promise<ImportAsset[]> {
  const assets: ImportAsset[] = [];
  for (const file of files) {
    signal?.throwIfAborted();
    const mime = mimeForExt(/\.([A-Za-z0-9]+)$/.exec(file.name)?.[1] ?? "") || file.type;
    if (!isImageMime(mime)) throw new Error(`Unsupported import image: ${file.name}`);
    if (file.size > IMPORT_LIMITS.attachmentBytes)
      throw new Error(`Import image exceeds 5 MiB: ${file.name}`);
    assets.push(prepareImportAsset(sourcePath(file), mime, new Uint8Array(await file.arrayBuffer())));
    signal?.throwIfAborted();
  }
  return assets;
}
async function previousImageSelection(
  items: ImportPreviewItem[],
  source: ImportSource,
  candidates: {
    file: File;
    path: string;
    id: string;
  }[],
  assets: ImportAsset[],
  used: Set<File>,
  signal?: AbortSignal,
) {
  if (used.size === candidates.length) return assets;
  const extra = new Map<string, File[]>();
  for (const item of items) {
    if (!item.markdown.includes("![")) continue;
    const files = rewriteImportImages(item.markdown, item.sourcePath, candidates, "oldReceipt")
      .assets.map((entry) => entry.file)
      .filter((file) => !used.has(file));
    if (files.length) extra.set(normalizeImportFilePath(item.sourcePath), files);
  }
  if (!extra.size) return assets;
  const prior = await exec<{
    path: string;
  }>(
    `SELECT DISTINCT json_extract(value,'$.path') AS path FROM _meta
     WHERE key GLOB 'import:v1:*' AND CASE WHEN json_valid(value) THEN
       json_extract(value,'$.source')=? AND json_extract(value,'$.path') IN (${[...extra].map(() => "?").join(",")})
     END`,
    [source, ...extra.keys()],
  );
  const references: {
    path: string;
    id: string;
  }[] = [...assets];
  let remaining = IMPORT_LIMITS.bytes - assets.reduce((n, asset) => n + asset.bytes.length, 0);
  for (const file of new Set(prior.flatMap((row) => extra.get(row.path) ?? []))) {
    if (!file.size || file.size > remaining || file.size > IMPORT_LIMITS.attachmentBytes) continue;
    remaining -= file.size;
    try {
      const [asset] = await readImportAssets([file], signal);
      if (asset) references.push({ path: asset.path, id: asset.id });
    } catch {
      signal?.throwIfAborted();
    }
  }
  return references;
}
function sourcePath(file: File): string {
  return pickedImportPath(file);
}
function folderFrom(file: File): string | null {
  return folderFromPath(sourcePath(file));
}
function folderFromPath(path: string): string | null {
  const parts = path.split("/");
  return parts.length > 2 ? normFolder(parts.slice(1, -1).join("/")) : null;
}
export async function analyzeImport(
  files: File[],
  source: ImportSource = "files",
  signal?: AbortSignal,
  assetPool?: File[],
): Promise<ImportAnalysis> {
  signal?.throwIfAborted();
  const discovered = discoverImportFiles(files);
  if (discovered.notes.length > IMPORT_LIMITS.notes)
    throw new ImportCapacityError("Analyze up to 200 notes per batch.");
  if (discovered.notes.reduce((total, file) => total + file.size, 0) > IMPORT_LIMITS.bytes)
    throw new ImportCapacityError("Analyze up to 32 MiB per batch.");
  for (const file of discovered.notes) {
    if (file.size > IMPORT_LIMITS.noteBytes) throw new Error(`Note exceeds 2 MiB: ${file.name}`);
  }
  const items: ImportPreviewItem[] = [];
  const unreadable: string[] = [];
  const ignored = discovered.ignored;
  const html = files.some((f) => IS_HTML.test(f.name)) ? await import("@/lib/htmlmd") : null;
  try {
    for (const [index, file] of discovered.notes.entries()) {
      signal?.throwIfAborted();
      if (!TAKEN.test(file.name)) continue;
      let raw: string;
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const encoding =
          bytes[0] === 255 && bytes[1] === 254
            ? "utf-16le"
            : bytes[0] === 254 && bytes[1] === 255
              ? "utf-16be"
              : "utf-8";
        raw = new TextDecoder(encoding, { fatal: true }).decode(bytes);
        if (raw.includes("\0")) throw new Error("Binary data in a text file");
      } catch {
        unreadable.push(sourcePath(file));
        continue;
      }
      signal?.throwIfAborted();
      let kind: NoteKind = "note";
      let status: TaskStatus | null = null;
      let text: string;
      let fields = new Map<string, string>();
      let named: string | null = null;
      let metaCreated: number | null = null;
      let metaUpdated: number | null = null;
      const legacyTexts: NonNullable<ImportPreviewItem["legacyTexts"]> = [];
      try {
        if (html && IS_HTML.test(file.name)) {
          const parsed = html.htmlToNote(raw);
          text = parsed.markdown;
          named = parsed.title;
          metaCreated = parsed.created;
          metaUpdated = parsed.updated;
          for (const earlier of parsed.legacy ?? [])
            legacyTexts.push({
              markdown: earlier.markdown,
              kind: "note",
              status: null,
              isGoal: false,
              repair: earlier.repair,
            });
        } else {
          const read = readImportText(raw, /\.txt$/i.test(file.name));
          text = read.body;
          fields = read.fields;
          if (read.legacyBody !== undefined) {
            const task = ["task", "stitch"].includes(read.legacyFields?.get("kind") ?? "");
            legacyTexts.push({
              markdown: read.legacyBody,
              kind: task ? "task" : "note",
              status: task ? (read.legacyFields?.get("status") === "done" ? "done" : "open") : null,
              isGoal: task && read.legacyFields?.get("goal") === "true",
            });
          }
          if (fields.get("kind") === "task" || fields.get("kind") === "stitch") {
            kind = "task";
            status = fields.get("status") === "done" ? "done" : "open";
          }
        }
      } catch {
        unreadable.push(sourcePath(file));
        continue;
      }
      const title = named ?? fields.get("openmindestro-title") ?? file.name.replace(TAKEN, "");
      const mtime =
        Number.isFinite(file.lastModified) && file.lastModified > 0 ? file.lastModified : null;
      items.push({
        key: `${index}:${sourcePath(file)}`,
        externalId: sourcePath(file),
        sourcePath: sourcePath(file),
        ...(file.webkitRelativePath && file.webkitRelativePath !== sourcePath(file)
          ? {
              legacySourcePath: file.webkitRelativePath,
              legacyFolder: folderFromPath(file.webkitRelativePath),
            }
          : {}),
        title,
        markdown: text,
        ...(legacyTexts.length ? { legacyTexts } : {}),
        folder: normFolder(fields.get("openmindestro-project") ?? "") ?? folderFrom(file),
        kind,
        status,
        isGoal: kind === "task" && fields.get("goal") === "true",
        created: dateFrom(fields, CREATED_KEYS) ?? metaCreated ?? mtime,
        updated: dateFrom(fields, UPDATED_KEYS) ?? metaUpdated ?? mtime,
        format: IS_HTML.test(file.name) ? "html" : /\.txt$/i.test(file.name) ? "text" : "markdown",
        duplicate: "new",
      });
    }
  } finally {
    html?.disposeConverter();
  }
  const pool = assetPool ? discoverImportFiles(assetPool).assets : discovered.assets;
  const candidates = pool.map((file) => ({
    file,
    path: normalizeImportFilePath(sourcePath(file)),
    id: sourcePath(file),
  }));
  const used = new Set(
    items.flatMap((item) =>
      rewriteImportImages(item.markdown, item.sourcePath, candidates).assets.map((asset) => asset.file),
    ),
  );
  const batchAttachments = [...used];
  if (
    discovered.notes.length + batchAttachments.length > IMPORT_LIMITS.files ||
    [...discovered.notes, ...batchAttachments].reduce((sum, file) => sum + file.size, 0) >
      IMPORT_LIMITS.bytes
  )
    throw new ImportCapacityError(
      "This batch needs to be split to keep its notes and images within the import budget.",
    );
  const assets = await readImportAssets(batchAttachments, signal);
  const analysis: ImportAnalysis = {
    source,
    items,
    attachments: batchAttachments,
    ignored,
    unreadable,
  };
  analysis.warnings = items.flatMap(
    (item) => rewriteImportImages(item.markdown, item.sourcePath, assets).warnings,
  );
  preparedAssets.set(analysis, assets);
  const legacyAssets = assets.map((asset) => ({ ...asset, path: asset.path.replace(/\\/g, "/") }));
  const previous = await previousImageSelection(items, source, candidates, assets, used, signal);
  const receiptKeys = items.map((item) => {
    const current = rewriteImportImages(item.markdown, item.sourcePath, assets).markdown;
    const keys = [{ key: importReceiptKey({ ...item, source }, current), repair: false }];
    if (item.markdown.includes("![")) {
      const earlier = new Set([
        item.markdown,
        rewriteImportImages(item.markdown, item.sourcePath, assets, "oldReceipt").markdown,
      ]);
      if (previous.length > assets.length)
        earlier.add(
          rewriteImportImages(item.markdown, item.sourcePath, previous, "oldReceipt").markdown,
        );
      earlier.delete(current);
      for (const old of earlier)
        keys.push({ key: importReceiptKey({ ...item, source }, old), repair: true });
    }
    for (const earlier of item.legacyTexts ?? [])
      keys.push({
        key: importReceiptKey(
          { ...item, ...earlier, source },
          rewriteImportImages(earlier.markdown, item.sourcePath, assets).markdown,
        ),
        repair: Boolean(earlier.repair),
      });
    if (item.legacySourcePath) {
      try {
        keys.push({
          key: importReceiptKey(
            { ...item, source, sourcePath: item.legacySourcePath, folder: item.legacyFolder ?? null },
            rewriteImportImages(item.markdown, item.legacySourcePath, legacyAssets).markdown,
          ),
          repair: false,
        });
      } catch {}
      for (const earlier of item.legacyTexts ?? []) {
        try {
          keys.push({
            key: importReceiptKey(
              {
                ...item,
                ...earlier,
                source,
                sourcePath: item.legacySourcePath,
                folder: item.legacyFolder ?? null,
              },
              rewriteImportImages(earlier.markdown, item.legacySourcePath, legacyAssets).markdown,
            ),
            repair: Boolean(earlier.repair),
          });
        } catch {}
      }
    }
    return keys;
  });
  const keys = [...new Set(receiptKeys.flat().map((entry) => entry.key))];
  const receipts = new Set<string>();
  for (let start = 0; start < keys.length; start += 900) {
    signal?.throwIfAborted();
    const batch = keys.slice(start, start + 900);
    const rows = await exec<{
      key: string;
    }>(`SELECT key FROM _meta WHERE key IN (${batch.map(() => "?").join(",")})`, batch);
    for (const row of rows) receipts.add(row.key);
  }
  const seen = new Map<
    string,
    {
      markdown: string;
      kind: NoteKind;
      status: TaskStatus | null;
      isGoal: boolean;
    }[]
  >();
  const groupKey = (note: { title: string; folder: string | null }) =>
    JSON.stringify([note.folder, note.title.trim().toLowerCase()]);
  for (const note of await findAllByTitles(items.map((item) => item.title))) {
    const key = groupKey(note);
    const group = seen.get(key) ?? [];
    group.push({
      markdown: note.content_md,
      kind: note.kind,
      status: note.task_status,
      isGoal: note.is_goal === 1,
    });
    seen.set(key, group);
  }
  for (const [index, item] of items.entries()) {
    signal?.throwIfAborted();
    const key = groupKey(item);
    const prior = seen.get(key) ?? [];
    seen.set(key, prior);
    const normalized = rewriteImportImages(item.markdown, item.sourcePath, assets).markdown;
    const itemKeys = receiptKeys[index]!;
    const exact =
      itemKeys.some((entry) => !entry.repair && receipts.has(entry.key)) ||
      prior.some(
        (note) =>
          note.markdown.trim() === normalized.trim() &&
          note.kind === item.kind &&
          note.status === item.status &&
          note.isGoal === Boolean(item.isGoal),
      );
    const repair = !exact && itemKeys.some((entry) => entry.repair && receipts.has(entry.key));
    item.duplicate = exact ? "exact" : repair ? "repair" : prior.length ? "changed" : "new";
    prior.push({
      markdown: normalized,
      kind: item.kind,
      status: item.status,
      isGoal: Boolean(item.isGoal),
    });
  }
  return analysis;
}
export async function commitImport(
  analysis: ImportAnalysis,
  selectedKeys?: ReadonlySet<string>,
  omitRepeatedTitles = false,
): Promise<ImportResult> {
  const assets = preparedAssets.get(analysis) ?? (await readImportAssets(analysis.attachments));
  const items = analysis.items.filter((item) =>
    selectedKeys
      ? selectedKeys.has(item.key) || item.duplicate === "exact"
      : item.duplicate !== "repair",
  );
  const plan = buildImportPlan(
    items.map((item) => ({
      ...item,
      source: analysis.source,
      omitRepeatedTitle: omitRepeatedTitles && item.format === "markdown",
    })),
    assets,
  );
  const rows = plan.statements.length ? await execBatch(plan.statements) : [];
  const imported = plan.results.filter((entry) => rows[entry.statement]?.length === 1);
  return {
    imported: imported.length,
    ids: imported.map((entry) => entry.id),
    skipped: plan.skipped + plan.results.length - imported.length,
    conflicts: imported.filter((entry) => entry.changed).length,
    warnings: plan.warnings,
    unreadable: analysis.unreadable,
    ignored: analysis.ignored,
    notSelected: analysis.items.length - items.length,
    report: plan.results.map((entry) => ({
      sourcePath: entry.sourcePath,
      noteId: entry.id,
      outcome: rows[entry.statement]?.length === 1 ? "imported" : "already-imported",
    })),
  };
}
function directoryFiles(files: FileList | File[]): File[] {
  return [...files].filter((file) => {
    const path = file.webkitRelativePath || file.name;
    return !path.split("/").some((segment) => segment.startsWith("."));
  });
}
export function planImportSession(files: File[], directory: boolean) {
  const plan = discoverImportFiles(files, directory);
  plan.notes.sort((a, b) =>
    sourcePath(a) < sourcePath(b) ? -1 : sourcePath(a) > sourcePath(b) ? 1 : 0,
  );
  return {
    ...plan,
    batched:
      plan.notes.length + plan.assets.length > IMPORT_LIMITS.files ||
      plan.notes.length > IMPORT_LIMITS.notes ||
      [...plan.notes, ...plan.assets].reduce((sum, file) => sum + file.size, 0) > IMPORT_LIMITS.bytes,
  };
}
export async function analyzeDirectory(
  files: FileList | File[],
  source: ImportSource = "folder",
  signal?: AbortSignal,
): Promise<ImportAnalysis> {
  return analyzeImport(directoryFiles(files), source, signal);
}
