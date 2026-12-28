import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { extractTags, extractWikiLinks, normTitle } from "@/lib/corpus";
import { countWords } from "@/lib/text";
import { escapedAt, rewriteProse } from "@/lib/import-prose";
import type { BatchStatement } from "@/lib/db/client";
export const IMPORT_LIMITS = {
  files: 1000,
  notes: 200,
  bytes: 32 * 1024 * 1024,
  noteBytes: 2 * 1024 * 1024,
  attachmentBytes: 5 * 1024 * 1024,
} as const;
export class ImportCapacityError extends Error {}
export const IMPORT_RECEIPT_PREFIX = "import:v1:";
const encoder = new TextEncoder();
export const importDigest = (input: string | Uint8Array) =>
  bytesToHex(sha256(typeof input === "string" ? encoder.encode(input) : input));
export type ImportAsset = {
  path: string;
  mime: string;
  bytes: Uint8Array;
  id: string;
};
export type PlannedImportNote = {
  omitRepeatedTitle?: boolean;
  source: string;
  sourcePath: string;
  title: string;
  markdown: string;
  folder: string | null;
  kind: "note" | "task";
  status: "open" | "done" | null;
  isGoal?: boolean;
  created: number | null;
  updated: number | null;
  duplicate: "new" | "exact" | "changed" | "repair";
};
export type ImportWarning = {
  path: string;
  reference: string;
};
export function normalizeImportFilePath(path: string): string {
  if (!path || path.includes("\u0000") || /^(?:\/|[a-z]:[\\/]|[a-z][a-z0-9+.-]*:\/\/)/i.test(path))
    throw new Error(
      `An import path must be relative to the selected folder: ${JSON.stringify(path).slice(0, 240)}`,
    );
  try {
    return normalizeRelativeSegments(path);
  } catch {
    throw new Error(
      `An import path leaves the selected folder or is empty: ${JSON.stringify(path).slice(0, 240)}`,
    );
  }
}
function normalizeRelativeSegments(path: string): string {
  const parts: string[] = [];
  for (const part of path.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") {
      if (!parts.length) throw new Error("An import path leaves the selected folder.");
      parts.pop();
    } else parts.push(part);
  }
  if (!parts.length) throw new Error("An import path is empty.");
  return parts.join("/");
}
export function pickedImportPath(file: { name: string; webkitRelativePath?: string }): string {
  const path = file.webkitRelativePath || file.name;
  const flattened = file.name.replace(/\\/g, "/");
  return file.webkitRelativePath && file.name.includes("\\") && path.endsWith(`/${flattened}`)
    ? path.slice(0, -flattened.length) + file.name
    : path;
}
export function prepareImportAsset(path: string, mime: string, bytes: Uint8Array): ImportAsset {
  if (!bytes.length || bytes.length > IMPORT_LIMITS.attachmentBytes)
    throw new Error("Import images must be nonempty and no larger than 5 MiB.");
  const hash = sha256
    .create()
    .update(encoder.encode(mime + "\n"))
    .update(bytes)
    .digest();
  return { path: normalizeImportFilePath(path), mime, bytes, id: `asset-${bytesToHex(hash)}` };
}
export function rewriteImportImages<
  T extends {
    path: string;
    id: string;
  },
>(markdown: string, notePath: string, assets: T[], mode: "current" | "oldReceipt" = "current") {
  const legacy = mode === "oldReceipt";
  const byPath = new Map<string, T>();
  for (const asset of assets) {
    const previous = byPath.get(asset.path);
    if (previous && previous.id !== asset.id)
      throw new Error(`Two different images have the same import path: ${asset.path}`);
    byPath.set(asset.path, asset);
  }
  const used = new Map<string, T>();
  const warnings: ImportWarning[] = [];
  const parent = normalizeImportFilePath(notePath).split("/").slice(0, -1).join("/");
  const resolve = (raw: string) => {
    if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(raw)) return null;
    let asset: T | undefined;
    try {
      const literal = raw.replace(/\\([\\()[\]])/g, "$1");
      let decoded = literal;
      try {
        decoded = decodeURIComponent(literal);
      } catch {}
      if (/^(?:\/|[a-z][a-z0-9+.-]*:)/i.test(decoded)) throw new Error("Not a relative reference");
      const relative = normalizeImportFilePath(parent ? `${parent}/${decoded}` : decoded);
      asset = byPath.get(relative);
      const flat = legacy ? raw : decoded;
      if (
        !asset &&
        (legacy || !parent) &&
        /^(?:\.\/)?assets\/[^/]+$/.test(raw) &&
        /^(?:\.\/)?assets\/[^/]+$/.test(flat) &&
        assets.every((entry) => !entry.path.includes("/"))
      ) {
        const filename = normalizeImportFilePath(flat).split("/").at(-1);
        if (filename) asset = byPath.get(filename);
      }
    } catch {}
    if (!asset) {
      warnings.push({ path: notePath, reference: raw });
      return null;
    }
    used.set(asset.id, asset);
    return `attachment://${asset.id}`;
  };
  const rewrite = (text: string) => {
    const output = text.replace(
      /!\[((?:\\[^\r\n]|[^\[\]\\\r\n])*)\]\((<[^>\r\n]+>|(?:\\[^\r\n]|[^\\()\r\n]|\((?:\\[^\r\n]|[^\\()\r\n])*\))*)\)/g,
      (whole, alt: string, target: string, offset: number) => {
        if (!legacy && escapedAt(text, offset)) return whole;
        const title = /(?:\s"[^"]*"|\s'[^']*')$/.exec(target);
        const path = title ? target.slice(0, title.index).trimEnd() : target;
        const raw = path.startsWith("<") && path.endsWith(">") ? path.slice(1, -1).trim() : path.trim();
        if (!raw) return whole;
        const reference = resolve(raw);
        return reference ? "![" + alt + "](" + reference + target.slice(path.length) + ")" : whole;
      },
    );
    return output.replace(
      /!\[\[([^\[\]|\r\n]+)(?:\|[^\]\r\n]*)?\]\]/g,
      (whole, target: string, offset: number) => {
        if (!legacy && escapedAt(output, offset)) return whole;
        const reference = resolve(target.trim());
        return reference ? "![](" + reference + ")" : whole;
      },
    );
  };
  const output = legacy ? rewrite(markdown) : rewriteProse(markdown, rewrite);
  return { markdown: output, assets: [...used.values()], warnings };
}
export function importReceiptKey(note: PlannedImportNote, markdown: string): string {
  return (
    IMPORT_RECEIPT_PREFIX +
    importDigest(
      JSON.stringify([
        note.source,
        normalizeImportFilePath(note.sourcePath),
        note.title,
        markdown,
        note.folder,
        note.kind,
        note.status,
        Boolean(note.isGoal),
      ]),
    )
  );
}
function date(value: number | null, fallback: number, now: number) {
  return value !== null && Number.isFinite(value) && value >= Date.UTC(1990, 0, 1)
    ? Math.round(Math.min(value, now))
    : fallback;
}
export function repeatedTitleLength(title: string, markdown: string): number {
  if (!title || !markdown.startsWith("# ") || /[#*_~<>[\\\]|\x60\r\n]/.test(title)) return 0;
  const heading = "# " + title;
  if (!markdown.startsWith(heading)) return 0;
  const rest = markdown.slice(heading.length);
  const end = /^(?:\r?\n){1,2}/.exec(rest);
  return end && /\S/.test(rest) ? heading.length + end[0].length : 0;
}
export function buildImportPlan(notes: PlannedImportNote[], assets: ImportAsset[], now = Date.now()) {
  if (notes.length > IMPORT_LIMITS.notes)
    throw new ImportCapacityError("Import up to 200 notes at a time.");
  const statements: BatchStatement[] = [];
  const results: {
    statement: number;
    id: string;
    changed: boolean;
    sourcePath: string;
  }[] = [];
  const warnings: ImportWarning[] = [];
  const seen = new Set<string>();
  const usedAssets = new Map<string, ImportAsset>();
  let bytes = 0;
  let skipped = 0;
  const prepared = notes.flatMap((note) => {
    if (note.duplicate === "exact") {
      skipped++;
      return [];
    }
    if (encoder.encode(note.markdown).byteLength > IMPORT_LIMITS.noteBytes)
      throw new Error("Each imported note must be no larger than 2 MiB.");
    const normalized = rewriteImportImages(note.markdown, note.sourcePath, assets);
    const key = importReceiptKey(note, normalized.markdown);
    if (seen.has(key)) {
      skipped++;
      return [];
    }
    seen.add(key);
    bytes += encoder.encode(normalized.markdown).byteLength;
    warnings.push(...normalized.warnings);
    for (const asset of normalized.assets) usedAssets.set(asset.id, asset);
    const offset = note.omitRepeatedTitle ? repeatedTitleLength(note.title, normalized.markdown) : 0;
    return [{ note, markdown: normalized.markdown.slice(offset), key }];
  });
  for (const asset of usedAssets.values()) {
    bytes += asset.bytes.byteLength;
    statements.push({
      sql: `INSERT INTO attachments (id,mime,bytes,created_at) VALUES (?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET id=excluded.id WHERE attachments.mime=excluded.mime AND attachments.bytes=excluded.bytes RETURNING id`,
      params: [asset.id, asset.mime, asset.bytes, now],
      requireRows: 1,
    });
  }
  if (bytes > IMPORT_LIMITS.bytes) throw new ImportCapacityError("Import up to 32 MiB at a time.");
  for (const { note, markdown, key } of prepared) {
    const id = `import-${key.slice(IMPORT_RECEIPT_PREFIX.length)}`;
    const created = date(note.created, now, now);
    const updated = Math.max(created, date(note.updated, created, now));
    const condition = " WHERE NOT EXISTS (SELECT 1 FROM _meta WHERE key=?)";
    results.push({
      statement: statements.length,
      id,
      changed: note.duplicate === "changed" || note.duplicate === "repair",
      sourcePath: note.sourcePath,
    });
    statements.push({
      sql: `INSERT INTO notes (id,kind,title,content_md,task_status,word_count,folder,is_goal,created_at,updated_at)
      SELECT ?,?,?,?,?,?,?,?,?,?${condition} RETURNING id`,
      params: [
        id,
        note.kind,
        note.title,
        markdown,
        note.kind === "task" ? (note.status ?? "open") : null,
        countWords(markdown),
        note.folder,
        note.kind === "task" && note.isGoal ? 1 : 0,
        created,
        updated,
        key,
      ],
    });
    for (const title of extractWikiLinks(markdown))
      statements.push({
        sql: `INSERT OR IGNORE INTO links (from_note,to_title_norm,kind,created_at) SELECT ?,?,'wiki',?${condition}`,
        params: [id, normTitle(title), now, key],
      });
    for (const tag of extractTags(markdown))
      statements.push({
        sql: `INSERT OR IGNORE INTO note_tags (note_id,tag) SELECT ?,?${condition}`,
        params: [id, tag, key],
      });
    statements.push({
      sql: "INSERT INTO _meta (key,value) VALUES (?,?) ON CONFLICT(key) DO NOTHING",
      params: [
        key,
        JSON.stringify({
          version: 1,
          source: note.source,
          path: normalizeImportFilePath(note.sourcePath),
          noteId: id,
          importedAt: now,
        }),
      ],
    });
  }
  if (statements.length > 4096)
    throw new ImportCapacityError(
      "This import has too many links or tags. Select a smaller group of notes.",
    );
  return { statements, results, warnings, skipped };
}
