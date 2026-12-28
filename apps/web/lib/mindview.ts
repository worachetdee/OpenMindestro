import type { CorpusGraph, CorpusNote } from "@/lib/corpus";
import type { SpaceLayout } from "@/lib/space";
import { enforceSpacing } from "@/lib/arrange";
export type MindFilter = "all" | "notes" | "tasks" | "goals";
export type MindSort = "natural" | "priority" | "due" | "goal" | "urgency";
export const MIND_FILTER_KEY = "om-mind-filter";
export const MIND_SORT_KEY = "om-mind-sort";
export const MIND_FILTERS: readonly MindFilter[] = ["all", "notes", "tasks", "goals"];
export const MIND_SORTS: readonly MindSort[] = ["natural", "priority", "due", "goal", "urgency"];
export function readMindFilter(): MindFilter {
  if (typeof window === "undefined") return "all";
  try {
    const value = localStorage.getItem(MIND_FILTER_KEY);
    return MIND_FILTERS.includes(value as MindFilter) ? (value as MindFilter) : "all";
  } catch {
    return "all";
  }
}
export function readMindSort(): MindSort {
  if (typeof window === "undefined") return "natural";
  try {
    const value = localStorage.getItem(MIND_SORT_KEY);
    return MIND_SORTS.includes(value as MindSort) ? (value as MindSort) : "natural";
  } catch {
    return "natural";
  }
}
export function writeMindFilter(value: MindFilter): void {
  try {
    localStorage.setItem(MIND_FILTER_KEY, value);
  } catch {}
}
export function writeMindSort(value: MindSort): void {
  try {
    localStorage.setItem(MIND_SORT_KEY, value);
  } catch {}
}
export function mindFilterMatches(
  note: Pick<CorpusNote, "kind" | "is_goal">,
  filter: MindFilter,
): boolean {
  if (filter === "all") return true;
  if (filter === "tasks") return note.kind === "task";
  if (filter === "goals") return note.is_goal === 1;
  return note.kind === "note" && note.is_goal !== 1;
}
export function filterMindGraph(graph: CorpusGraph, filter: MindFilter): CorpusGraph {
  if (filter === "all") return graph;
  const notes = graph.notes.filter((note) => mindFilterMatches(note, filter));
  const ids = new Set(notes.map((note) => note.id));
  return {
    notes,
    edges: graph.edges.filter((edge) => ids.has(edge.from) && ids.has(edge.to)),
    phantoms: [],
  };
}
export function taskUrgency(
  note: Pick<CorpusNote, "kind" | "task_status" | "priority" | "due_at">,
  now = Date.now(),
): number {
  if (note.kind !== "task" || note.task_status === "done") return 0;
  const priority =
    note.priority === "high"
      ? 0.5
      : note.priority === "medium"
        ? 0.32
        : note.priority === "low"
          ? 0.16
          : 0.08;
  if (note.due_at === null) return priority;
  const left = note.due_at - now;
  const day = 86400000;
  const due =
    left <= 0 ? 0.5 : left <= day ? 0.38 : left <= 3 * day ? 0.24 : left <= 7 * day ? 0.12 : 0.04;
  return Math.min(1, priority + due);
}
export function taskPriorityWeight(
  note: Pick<CorpusNote, "kind" | "task_status" | "priority">,
): number {
  if (note.kind !== "task" || note.task_status === "done") return 0;
  return note.priority === "high"
    ? 1
    : note.priority === "medium"
      ? 0.64
      : note.priority === "low"
        ? 0.32
        : 0;
}
export function taskDueWeight(
  note: Pick<CorpusNote, "kind" | "task_status" | "due_at">,
  now = Date.now(),
): number {
  if (note.kind !== "task" || note.task_status === "done" || note.due_at === null) {
    return 0;
  }
  const left = note.due_at - now;
  const day = 86400000;
  return left <= 0
    ? 1
    : left <= day
      ? 0.82
      : left <= 3 * day
        ? 0.62
        : left <= 7 * day
          ? 0.42
          : left <= 30 * day
            ? 0.22
            : 0.1;
}
export function mindSortWeight(
  note: Pick<CorpusNote, "kind" | "task_status" | "priority" | "due_at" | "goal_id">,
  sort: MindSort,
  now = Date.now(),
): number {
  if (sort === "urgency") return taskUrgency(note, now);
  if (sort === "priority") return taskPriorityWeight(note);
  if (sort === "due") return taskDueWeight(note, now);
  if (sort === "goal") {
    return note.kind === "task" && note.goal_id ? 0.78 : 0;
  }
  return 0;
}
export function applyMindSort(
  layout: SpaceLayout,
  graph: CorpusGraph,
  sort: MindSort,
  now = Date.now(),
): void {
  if (sort === "natural") return;
  const nodes = new Map(layout.nodes.map((node) => [node.id, node]));
  const goalIds = new Set(graph.notes.filter((note) => note.is_goal === 1).map((note) => note.id));
  const core = nodes.get("center");
  if (!core) return;
  for (const note of graph.notes) {
    if (sort === "goal" && (!note.goal_id || !goalIds.has(note.goal_id))) {
      continue;
    }
    const weight = mindSortWeight(note, sort, now);
    if (weight <= 0) continue;
    const node = nodes.get(note.id);
    if (!node || node.pinned) continue;
    const goal = note.goal_id && goalIds.has(note.goal_id) ? nodes.get(note.goal_id) : null;
    const target = goal ?? core;
    const pull = 0.12 + weight * 0.58;
    node.tx += (target.tx - node.tx) * pull;
    node.ty += (target.ty - node.ty) * pull;
  }
  enforceSpacing(layout);
  layout.extent = Math.max(160, ...layout.nodes.map((node) => Math.hypot(node.tx, node.ty) + 160));
}
