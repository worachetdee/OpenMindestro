export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;
export const ATTACHMENT_SCHEME = "attachment://";
const EXT_BY_MIME: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
  "image/svg+xml": "svg",
  "image/avif": "avif",
};
const MIME_BY_EXT: Record<string, string> = Object.fromEntries(
  Object.entries(EXT_BY_MIME).map(([mime, ext]) => [ext, mime]),
);
MIME_BY_EXT.jpeg = "image/jpeg";
export function isImageMime(mime: string): boolean {
  return Object.hasOwn(EXT_BY_MIME, mime);
}
export function extFor(mime: string): string {
  return isImageMime(mime) ? EXT_BY_MIME[mime]! : "bin";
}
export function mimeForExt(ext: string): string | null {
  const key = ext.toLowerCase();
  return Object.hasOwn(MIME_BY_EXT, key) ? MIME_BY_EXT[key]! : null;
}
