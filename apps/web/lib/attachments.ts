import { exec } from "@/lib/db/client";
import { newId } from "@/lib/id";
import { MAX_ATTACHMENT_BYTES, isImageMime } from "@/lib/attachment-format";
export {
  MAX_ATTACHMENT_BYTES,
  ATTACHMENT_SCHEME,
  isImageMime,
  extFor,
  mimeForExt,
} from "@/lib/attachment-format";
export async function prepareImageBytes(file: File): Promise<{
  bytes: Uint8Array;
  mime: string;
}> {
  if (!isImageMime(file.type)) throw new Error(`not an image: ${file.type}`);
  const raw = new Uint8Array(await file.arrayBuffer());
  if (raw.byteLength <= MAX_ATTACHMENT_BYTES) {
    return { bytes: raw, mime: file.type };
  }
  if (file.type === "image/gif" || file.type === "image/svg+xml") {
    throw new Error(
      `this ${file.type === "image/gif" ? "gif" : "svg"} is ${(raw.byteLength / 1024 / 1024).toFixed(1)}MB and cannot be compressed without destroying it. The ceiling is ${MAX_ATTACHMENT_BYTES / 1024 / 1024}MB`,
    );
  }
  const bitmap = await createImageBitmap(file);
  try {
    let hasAlpha = false;
    if (file.type !== "image/jpeg") {
      const probe = document.createElement("canvas");
      probe.width = 64;
      probe.height = 64;
      const pctx = probe.getContext("2d")!;
      pctx.drawImage(bitmap, 0, 0, 64, 64);
      const d = pctx.getImageData(0, 0, 64, 64).data;
      for (let i = 3; i < d.length; i += 4) {
        if (d[i]! < 255) {
          hasAlpha = true;
          break;
        }
      }
    }
    const EDGES = [2560, 2048, 1600, 1280, 1024];
    const QUALITIES = [0.85, 0.75];
    for (const edge of EDGES) {
      const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
      const w = Math.max(1, Math.round(bitmap.width * scale));
      const h = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      canvas.getContext("2d")!.drawImage(bitmap, 0, 0, w, h);
      const rungs: [string, number | undefined][] = hasAlpha
        ? [["image/png", undefined]]
        : QUALITIES.map((q) => ["image/jpeg", q]);
      for (const [mime, q] of rungs) {
        const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, mime, q));
        if (blob && blob.size <= MAX_ATTACHMENT_BYTES) {
          return {
            bytes: new Uint8Array(await blob.arrayBuffer()),
            mime: blob.type,
          };
        }
      }
    }
    throw new Error(
      `this image stays over ${MAX_ATTACHMENT_BYTES / 1024 / 1024}MB even resized, so it cannot come in whole`,
    );
  } finally {
    bitmap.close();
  }
}
export async function saveAttachment(bytes: Uint8Array, mime: string, id = newId()): Promise<string> {
  if (!isImageMime(mime)) throw new Error(`not an image: ${mime}`);
  if (!(bytes instanceof Uint8Array) || !bytes.byteLength)
    throw new Error("An image must contain bytes.");
  if (bytes.byteLength > MAX_ATTACHMENT_BYTES) {
    throw new Error(
      `this image is ${(bytes.byteLength / 1024 / 1024).toFixed(1)}MB. The ceiling is ${MAX_ATTACHMENT_BYTES / 1024 / 1024}MB`,
    );
  }
  const rows = await exec<{
    id: string;
  }>(
    `INSERT INTO attachments (id, mime, bytes, created_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET id=excluded.id
       WHERE attachments.mime=excluded.mime AND attachments.bytes=excluded.bytes
     RETURNING id`,
    [id, mime, bytes, Date.now()],
  );
  if (rows.length !== 1)
    throw new Error("An existing attachment has different bytes. Nothing was replaced.");
  return id;
}
const urlCache = new Map<string, Promise<string | null>>();
export function resolveAttachment(id: string): Promise<string | null> {
  let hit = urlCache.get(id);
  if (!hit) {
    hit = (async () => {
      const rows = await exec<{
        mime: string;
        bytes: Uint8Array;
      }>("SELECT mime, bytes FROM attachments WHERE id = ? LIMIT 1", [id]);
      const row = rows[0];
      if (!row) return null;
      const source = row.bytes instanceof Uint8Array ? row.bytes : new Uint8Array(row.bytes);
      const bytes = new Uint8Array(source);
      return URL.createObjectURL(new Blob([bytes], { type: row.mime }));
    })();
    urlCache.set(id, hit);
    const evict = () => {
      if (urlCache.get(id) === hit) urlCache.delete(id);
    };
    void hit.then((url) => {
      if (url === null) evict();
    }, evict);
  }
  return hit;
}
export async function listAttachments(): Promise<
  {
    id: string;
    mime: string;
    bytes: Uint8Array;
    created_at: number;
  }[]
> {
  const rows = await exec<{
    id: string;
    mime: string;
    bytes: Uint8Array;
    created_at: number;
  }>("SELECT id, mime, bytes, created_at FROM attachments");
  return rows.map((r) => ({
    id: r.id,
    mime: r.mime,
    bytes: new Uint8Array(r.bytes),
    created_at: r.created_at,
  }));
}
