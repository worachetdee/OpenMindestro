import type { CorpusGraph } from "@/lib/corpus";
export type FocusMode = "focus" | "expanded";
export type FocusScope =
  | {
      kind: "project";
      folder: string;
    }
  | {
      kind: "loose";
    };
export const FOCUS_MODE_KEY = "om-focus-mode";
export const FOCUS_SCOPE_KEY = "om-focus-scope";
export function readFocusMode(): FocusMode {
  if (typeof window === "undefined") return "focus";
  try {
    return localStorage.getItem(FOCUS_MODE_KEY) === "expanded" ? "expanded" : "focus";
  } catch {
    return "focus";
  }
}
export function writeFocusMode(mode: FocusMode): void {
  try {
    localStorage.setItem(FOCUS_MODE_KEY, mode);
  } catch {}
}
export function readFocusScope(): FocusScope | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(FOCUS_SCOPE_KEY);
    if (!raw) return null;
    const v: unknown = JSON.parse(raw);
    if (!v || typeof v !== "object") return null;
    const kind = (
      v as {
        kind?: unknown;
      }
    ).kind;
    if (kind === "loose") return { kind: "loose" };
    const folder = (
      v as {
        folder?: unknown;
      }
    ).folder;
    if (kind === "project" && typeof folder === "string" && folder) return { kind: "project", folder };
    return null;
  } catch {
    return null;
  }
}
export function writeFocusScope(scope: FocusScope): void {
  try {
    localStorage.setItem(FOCUS_SCOPE_KEY, JSON.stringify(scope));
  } catch {}
}
export function inProject(folder: string | null, root: string): boolean {
  if (!folder) return false;
  return folder === root || folder.startsWith(`${root}/`);
}
export function projectRoot(folder: string): string {
  const cut = folder.indexOf("/");
  return cut === -1 ? folder : folder.slice(0, cut);
}
export interface FocusChoice {
  scope: FocusScope;
  folder: string | null;
  count: number;
}
export function focusChoices(graph: CorpusGraph, declared: string[] = []): FocusChoice[] {
  const counts = new Map<string, number>();
  let loose = 0;
  for (const note of graph.notes) {
    if (note.folder) {
      const root = projectRoot(note.folder);
      counts.set(root, (counts.get(root) ?? 0) + 1);
    } else {
      loose += 1;
    }
  }
  for (const name of declared) {
    const root = projectRoot(name);
    if (!counts.has(root)) counts.set(root, 0);
  }
  const out: FocusChoice[] = [...counts.entries()]
    .map(([folder, count]) => ({
      scope: { kind: "project" as const, folder },
      folder,
      count,
    }))
    .sort((a, b) => b.count - a.count || a.folder.localeCompare(b.folder));
  if (loose > 0) out.push({ scope: { kind: "loose" }, folder: null, count: loose });
  return out;
}
export function defaultScope(graph: CorpusGraph, activeNoteId: string | null): FocusScope {
  if (activeNoteId) {
    const active = graph.notes.find((n) => n.id === activeNoteId);
    if (active?.folder) return { kind: "project", folder: projectRoot(active.folder) };
  }
  const choices = focusChoices(graph);
  const project = choices.find((c) => c.scope.kind === "project");
  return project ? project.scope : { kind: "loose" };
}
export function resolveScope(
  graph: CorpusGraph,
  activeNoteId: string | null,
  declared: string[] = [],
  stored: FocusScope | null = readFocusScope(),
): FocusScope {
  if (stored) {
    if (stored.kind === "loose") return stored;
    if (graph.notes.some((n) => inProject(n.folder, stored.folder))) return stored;
    if (declared.some((d) => projectRoot(d) === stored.folder)) return stored;
  }
  return defaultScope(graph, activeNoteId);
}
export function scopeGraph(graph: CorpusGraph, scope: FocusScope): CorpusGraph {
  const scoped = graph.notes.filter((n) =>
    scope.kind === "loose" ? !n.folder : inProject(n.folder, scope.folder),
  );
  const ids = new Set(scoped.map((n) => n.id));
  const contextualGoalIds = new Set(
    graph.edges.filter((edge) => edge.kind === "goal" && ids.has(edge.from)).map((edge) => edge.to),
  );
  const notes = [
    ...scoped,
    ...graph.notes.filter((note) => contextualGoalIds.has(note.id) && !ids.has(note.id)),
  ];
  for (const id of contextualGoalIds) ids.add(id);
  const edges = graph.edges.filter((e) => ids.has(e.from) && ids.has(e.to));
  const phantoms = graph.phantoms
    .map((p) => ({ title: p.title, from: p.from.filter((id) => ids.has(id)) }))
    .filter((p) => p.from.length > 0);
  return { notes, edges, phantoms };
}
