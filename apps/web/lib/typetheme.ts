import { EV } from "@/lib/events";
export const TYPE_THEMES = ["simplicity", "novelist", "professional"] as const;
export type TypeTheme = (typeof TYPE_THEMES)[number];
const KEY = "om-type-theme";
export function readTypeTheme(): TypeTheme {
  if (typeof document === "undefined") return "simplicity";
  const tt = document.documentElement.dataset.typeTheme;
  return tt && (TYPE_THEMES as readonly string[]).includes(tt) ? (tt as TypeTheme) : "simplicity";
}
export function noteTypeTheme(value: string | null | undefined): TypeTheme | null {
  return value && (TYPE_THEMES as readonly string[]).includes(value) ? (value as TypeTheme) : null;
}
export function applyTypeTheme(next: TypeTheme): void {
  if (typeof document === "undefined") return;
  if (next === "simplicity") delete document.documentElement.dataset.typeTheme;
  else document.documentElement.dataset.typeTheme = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {}
  window.dispatchEvent(new Event(EV.typeTheme));
}
export function typeThemeFace(theme: TypeTheme): {
  fontFamily: string;
} {
  switch (theme) {
    case "novelist":
      return { fontFamily: "var(--font-fraunces), serif" };
    case "professional":
      return { fontFamily: "var(--font-inter), sans-serif" };
    default:
      return { fontFamily: "var(--font-grotesk), sans-serif" };
  }
}
export function typeThemeBodyFace(theme: TypeTheme): {
  fontFamily: string;
} {
  switch (theme) {
    case "novelist":
      return { fontFamily: "var(--font-lora), serif" };
    case "professional":
      return { fontFamily: "var(--font-inter), sans-serif" };
    default:
      return { fontFamily: "var(--font-plex), sans-serif" };
  }
}
let canvasFaceKey = "";
let canvasFace = "'IBM Plex Sans', sans-serif";
export function canvasTypeFont(size: number, medium = false): string {
  if (typeof document !== "undefined") {
    const key = `${readTypeTheme()}:${document.documentElement.lang}`;
    if (key !== canvasFaceKey) {
      canvasFaceKey = key;
      canvasFace = getComputedStyle(document.body).fontFamily || canvasFace;
    }
  }
  return `${medium ? "500 " : ""}${size}px ${canvasFace}`;
}
