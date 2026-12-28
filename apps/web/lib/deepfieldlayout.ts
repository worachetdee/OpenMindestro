import type { CorpusGraph } from "@/lib/corpus";
import { projectRoot } from "@/lib/focus";
import { mindSortWeight, type MindSort } from "@/lib/mindview";
export interface CloudSeat {
  x: number;
  y: number;
  z: number;
}
export function cloudMemberSpread(
  memberCount: number,
  normalizedDegree: number,
  clusterCount: number,
  isGoal = false,
): number {
  const count = Math.max(1, memberCount);
  const degree = Math.max(0, Math.min(1, normalizedDegree));
  const spread =
    clusterCount <= 1
      ? (18 + Math.sqrt(count) * 6) * (0.72 + 0.28 * (1 - degree))
      : (9 + Math.sqrt(count) * 4) * (0.35 + 0.65 * (1 - degree));
  return spread * (isGoal ? 0.38 : 1);
}
export function recenterCloudSeats(seats: Iterable<CloudSeat>, clusterCount: number): void {
  const standing = [...seats];
  if (clusterCount <= 1 || standing.length === 0) return;
  const center = { x: 0, y: 0, z: 0 };
  for (const seat of standing) {
    center.x += seat.x;
    center.y += seat.y;
    center.z += seat.z;
  }
  center.x /= standing.length;
  center.y /= standing.length;
  center.z /= standing.length;
  for (const seat of standing) {
    seat.x -= center.x;
    seat.y -= center.y;
    seat.z -= center.z;
  }
}
export const cloudPrng = (seed: number) => {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
export const cloudHash = (s: string) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
};
export const cloudCluster = (n: { folder: string | null }) =>
  n.folder ? projectRoot(n.folder) : "@loose";
export function seatCloud(
  graph: Pick<CorpusGraph, "notes" | "edges">,
  sort: MindSort,
): Map<string, CloudSeat> {
  const graphNoteById = new Map(graph.notes.map((note) => [note.id, note]));
  const degree = new Map<string, number>();
  for (const e of graph.edges) {
    degree.set(e.from, (degree.get(e.from) ?? 0) + 1);
    degree.set(e.to, (degree.get(e.to) ?? 0) + 1);
  }
  const maxDeg = Math.max(1, ...degree.values());
  const clusterOf = cloudCluster;
  const members = new Map<string, number>();
  for (const n of graph.notes) members.set(clusterOf(n), (members.get(clusterOf(n)) ?? 0) + 1);
  const clusterSeat = new Map<
    string,
    {
      x: number;
      y: number;
      z: number;
    }
  >();
  {
    const names = [...members.keys()].sort();
    const GOLD = Math.PI * (3 - Math.sqrt(5));
    names.forEach((name, i) => {
      const count = members.get(name)!;
      const cr = cloudPrng(cloudHash(`cluster:${name}`));
      const u = names.length > 1 ? 1 - (2 * (i + 0.5)) / names.length : 0;
      const th = i * GOLD + cr() * 0.5;
      const sq = Math.sqrt(Math.max(0, 1 - u * u));
      const rad = 56 + cr() * 16 + Math.min(24, Math.sqrt(count) * 4);
      clusterSeat.set(name, {
        x: sq * Math.cos(th) * rad,
        y: u * rad * 0.72,
        z: sq * Math.sin(th) * rad,
      });
    });
  }
  const seatOf = new Map<
    string,
    {
      x: number;
      y: number;
      z: number;
    }
  >();
  for (const note of graph.notes) {
    const nr0 = cloudPrng(cloudHash(note.id));
    const deg0 = (degree.get(note.id) ?? 0) / maxDeg;
    const home = clusterSeat.get(clusterOf(note))!;
    const spread = cloudMemberSpread(
      members.get(clusterOf(note)) ?? 1,
      deg0,
      clusterSeat.size,
      note.is_goal === 1,
    );
    const u0 = nr0() * 2 - 1;
    const th0 = nr0() * Math.PI * 2;
    const sq0 = Math.sqrt(1 - u0 * u0);
    seatOf.set(note.id, {
      x: home.x + sq0 * Math.cos(th0) * spread,
      y: home.y + u0 * spread * 0.8,
      z: home.z + sq0 * Math.sin(th0) * spread,
    });
  }
  recenterCloudSeats(seatOf.values(), clusterSeat.size);
  const projectSortTarget = new Map<
    string,
    {
      x: number;
      y: number;
      z: number;
      n: number;
    }
  >();
  for (const note of graph.notes) {
    if (!note.folder) continue;
    const seat = seatOf.get(note.id);
    if (!seat) continue;
    const root = projectRoot(note.folder);
    const sum = projectSortTarget.get(root) ?? { x: 0, y: 0, z: 0, n: 0 };
    sum.x += seat.x;
    sum.y += seat.y;
    sum.z += seat.z;
    sum.n += 1;
    projectSortTarget.set(root, sum);
  }
  for (const center of projectSortTarget.values()) {
    center.x /= center.n;
    center.y /= center.n;
    center.z /= center.n;
  }
  if (sort !== "natural") {
    const now = Date.now();
    for (const note of graph.notes) {
      if (sort === "goal" && (!note.goal_id || graphNoteById.get(note.goal_id)?.is_goal !== 1)) {
        continue;
      }
      const weight = mindSortWeight(note, sort, now);
      if (weight <= 0) continue;
      const seat = seatOf.get(note.id);
      if (!seat) continue;
      const goal =
        note.goal_id && graphNoteById.get(note.goal_id)?.is_goal === 1
          ? seatOf.get(note.goal_id)
          : null;
      const projectTarget = note.folder ? projectSortTarget.get(projectRoot(note.folder)) : null;
      const target = goal ?? projectTarget ?? { x: 0, y: 0, z: 0 };
      const pull = 0.12 + weight * 0.58;
      seat.x += (target.x - seat.x) * pull;
      seat.y += (target.y - seat.y) * pull;
      seat.z += (target.z - seat.z) * pull;
    }
  }
  return seatOf;
}
