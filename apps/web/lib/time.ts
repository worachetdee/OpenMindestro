import { readLang } from "@/lib/i18n";
export function timeAgo(ts: number): string {
  const lang = readLang();
  const minutes = Math.floor((Date.now() - ts) / 60000);
  if (minutes < 1) return lang === "ja" ? "たった今" : lang === "th" ? "เมื่อกี้" : "just now";
  const unit = (n: number, u: string) =>
    lang === "ja" ? `${n}${u}前` : lang === "th" ? `${n}${u} ที่แล้ว` : `${n}${u} ago`;
  if (minutes < 60) return unit(minutes, "m");
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return unit(hours, "h");
  return unit(Math.floor(hours / 24), "d");
}
export function timeAgoShort(ts: number): string {
  const lang = readLang();
  const minutes = Math.floor((Date.now() - ts) / 60000);
  if (minutes < 1) return lang === "ja" ? "今" : lang === "th" ? "ตอนนี้" : "now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}
