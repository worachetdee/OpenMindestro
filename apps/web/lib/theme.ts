export interface MapPalette {
  ground: string;
  surface: string;
  edge: string;
  ink: string;
  ink2: string;
  node: string;
  nodeAlt: string;
  link: string;
  task: string;
  done: string;
}
export type ThemeChoice = "light" | "dim" | "dark";
export const THEME_CHOICES: readonly ThemeChoice[] = ["light", "dim", "dark"];
const THEME_COLOR: Record<ThemeChoice, string> = {
  light: "#faf9f6",
  dim: "#2b2a26",
  dark: "#131311",
};
export function currentTheme(): ThemeChoice {
  if (typeof document === "undefined") return "light";
  const root = document.documentElement;
  if (root.dataset.theme !== "dark") return "light";
  return root.dataset.dim !== undefined ? "dim" : "dark";
}
export function applyTheme(choice: ThemeChoice): void {
  const root = document.documentElement;
  root.dataset.theme = choice === "light" ? "light" : "dark";
  if (choice === "dim") root.dataset.dim = "";
  else delete root.dataset.dim;
  syncThemeColorMeta(choice);
  try {
    localStorage.setItem("om-theme", choice);
  } catch {}
}
export function syncThemeColorMeta(theme: ThemeChoice): void {
  if (typeof document === "undefined") return;
  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]:not([media])');
  if (!meta) {
    meta = document.createElement("meta");
    meta.name = "theme-color";
    document.head.appendChild(meta);
  }
  meta.content = THEME_COLOR[theme];
}
export function readMapPalette(): MapPalette {
  const style = getComputedStyle(document.documentElement);
  const token = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
  const ink = token("--ink", "#1c1b17");
  const node = token("--node", ink);
  return {
    ground: token("--bg", "#faf9f6"),
    surface: token("--surface", "#ffffff"),
    edge: token("--line-strong", "#c9c6bb"),
    ink,
    ink2: token("--ink-2", "#6e6c63"),
    node,
    nodeAlt: token("--node-alt", node),
    link: token("--link", node),
    task: token("--task", "#a95606"),
    done: token("--done", "#2d7b31"),
  };
}
