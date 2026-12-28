import { EV } from "@/lib/events";
export const BACKGROUND_EFFECTS = ["none", "particles", "snowing"] as const;
export type BackgroundEffect = (typeof BACKGROUND_EFFECTS)[number];
export const BACKGROUND_KEY = "om-background";
export function normalizeBackgroundEffect(value: unknown): BackgroundEffect {
  if (value === "particles" || value === "snowing") return value;
  return "none";
}
function display(effect: BackgroundEffect) {
  if (effect === "none") delete document.documentElement.dataset.background;
  else document.documentElement.dataset.background = effect;
}
export function readBackgroundEffect(): BackgroundEffect {
  if (typeof document === "undefined") return "none";
  const current = document.documentElement.dataset.background;
  if (current) return normalizeBackgroundEffect(current);
  try {
    return normalizeBackgroundEffect(localStorage.getItem(BACKGROUND_KEY));
  } catch {
    return "none";
  }
}
export function applyBackgroundEffect(next: BackgroundEffect): void {
  if (typeof document === "undefined") return;
  display(next);
  try {
    if (next === "none") localStorage.removeItem(BACKGROUND_KEY);
    else localStorage.setItem(BACKGROUND_KEY, next);
  } catch {}
  window.dispatchEvent(new Event(EV.background));
}
export function observeBackground(update: (effect: BackgroundEffect) => void) {
  const sync = () => update(readBackgroundEffect());
  const storage = (event: StorageEvent) => {
    if (event.key !== BACKGROUND_KEY && event.key !== null) return;
    const next = normalizeBackgroundEffect(event.newValue);
    display(next);
    update(next);
  };
  sync();
  window.addEventListener(EV.background, sync);
  window.addEventListener("storage", storage);
  return () => {
    window.removeEventListener(EV.background, sync);
    window.removeEventListener("storage", storage);
  };
}
