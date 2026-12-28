import { isImageMime, mimeForExt } from "@/lib/attachment-format";
import { normalizeImportFilePath, pickedImportPath } from "@/lib/importplan";
export const IMPORT_NOTE_EXTENSION = /\.(md|markdown|txt|html?)$/i;
export function importFileKind(file: Pick<File, "name" | "type">) {
  if (IMPORT_NOTE_EXTENSION.test(file.name)) return "note";
  const mime = mimeForExt(file.name.split(".").at(-1) ?? "") ?? file.type;
  return isImageMime(mime) ? "image" : "unsupported";
}
export function discoverImportFiles(files: File[], directory = false) {
  const visible = directory
    ? files.filter(
        (file) =>
          !pickedImportPath(file)
            .split("/")
            .some((part) => part.startsWith(".")),
      )
    : files;
  const paths = new Map<string, File>();
  const notes: File[] = [],
    assets: File[] = [];
  let ignored = 0;
  for (const file of visible) {
    const kind = importFileKind(file);
    if (kind === "unsupported") {
      ignored++;
      continue;
    }
    const path = normalizeImportFilePath(pickedImportPath(file));
    const previous = paths.get(path);
    if (previous && previous !== file)
      throw new Error(
        `Multiple selected files have the same import path: ${JSON.stringify(path)}. Select their containing folder to preserve their locations.`,
      );
    if (previous) continue;
    paths.set(path, file);
    (kind === "note" ? notes : assets).push(file);
  }
  return { notes, assets, ignored };
}
const METADATA_KEYS = new Set([
  "kind",
  "status",
  "goal",
  "created",
  "created_at",
  "created-at",
  "createdat",
  "date",
  "updated",
  "updated_at",
  "updated-at",
  "modified",
  "last-modified",
  "lastmod",
]);
export function readImportText(text: string, plainText = false) {
  const block = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*\r?\n?/.exec(text);
  if (!block) return { body: text, fields: new Map<string, string>() };
  const fields = new Map<string, string>();
  const legacyFields = new Map<string, string>();
  let understood = !plainText;
  for (const line of (block[1] ?? "").split(/\r?\n/)) {
    const oldPair = /^([A-Za-z_][\w-]*)[ \t]*:[ \t]*(.*)$/.exec(line.trim());
    if (oldPair)
      legacyFields.set(
        oldPair[1]!.toLowerCase(),
        (oldPair[2] ?? "").trim().replace(/^["']|["']$/g, ""),
      );
    const pair = /^([A-Za-z_][\w-]*)[ \t]*:[ \t]*(.*)$/.exec(line);
    const field = pair?.[1]?.toLowerCase();
    if (!plainText && (field === "openmindestro-title" || field === "openmindestro-project")) {
      try {
        const value = JSON.parse(pair?.[2] ?? "");
        if (
          fields.has(field) ||
          typeof value !== "string" ||
          value.includes("\0") ||
          (field === "openmindestro-project" &&
            value
              .split("/")
              .some((part) => !part.trim() || part === "." || part === ".." || part.includes("\\")))
        ) {
          understood = false;
        } else fields.set(field, value);
      } catch {
        understood = false;
      }
      continue;
    }
    if (
      !pair ||
      !METADATA_KEYS.has(pair[1]!.toLowerCase()) ||
      !pair[2] ||
      /^[>|[\]{&*!]/.test(pair[2]) ||
      /\s#/.test(pair[2])
    )
      understood = false;
    if (pair && !plainText) {
      const key = pair[1]!.toLowerCase();
      if (fields.has(key)) understood = false;
      const value = (pair[2] ?? "").trim().replace(/^["']|["']$/g, "");
      fields.set(key, value);
      const represented =
        key === "kind"
          ? ["note", "task", "stitch"].includes(value)
          : key === "status"
            ? ["open", "done"].includes(value)
            : key === "goal"
              ? ["true", "false"].includes(value)
              : Number.isFinite(Date.parse(value));
      if (!represented) understood = false;
    }
  }
  if (
    (fields.has("status") || fields.has("goal")) &&
    !["task", "stitch"].includes(fields.get("kind") ?? "")
  )
    understood = false;
  if (!understood) {
    fields.delete("openmindestro-title");
    fields.delete("openmindestro-project");
  }
  const stripped = text.slice(block[0].length).replace(/^\r?\n/, "");
  return {
    body: understood ? stripped : text,
    fields,
    ...(!understood ? { legacyBody: stripped, legacyFields } : {}),
  };
}
