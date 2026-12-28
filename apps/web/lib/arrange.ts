import { clearance, nodeFootprint } from "@/lib/pixel";
import type { SpaceLayout, SpaceNode } from "@/lib/space";
export type Arrangement =
  | "weave"
  | "shells"
  | "orchestra"
  | "force"
  | "layered"
  | "circular"
  | "grid"
  | "arc";
export interface ArrangementSpec {
  key: Arrangement;
  label: string;
  blurb: string;
  curve: number;
}
export const ARRANGEMENTS: ArrangementSpec[] = [
  {
    key: "orchestra",
    label: "Orchestra",
    blurb: "Goals, projects and work states take their rows facing you.",
    curve: 0.16,
  },
  {
    key: "weave",
    label: "Weave",
    blurb: "The home layout: hubs seat their branches, importance holds the center.",
    curve: 0,
  },
  {
    key: "shells",
    label: "Rings",
    blurb: "Work states unfold in rings from you; busy states grow more rings.",
    curve: 0.18,
  },
  {
    key: "force",
    label: "Settle",
    blurb: "The graph finds its own shape: same seed, same shape, every time.",
    curve: 0,
  },
  {
    key: "layered",
    label: "Layered",
    blurb: "Work states become columns, read from you toward finished and reference.",
    curve: 0,
  },
  {
    key: "circular",
    label: "Ring",
    blurb: "Everything on one ring; the links become chords you can count.",
    curve: 0.28,
  },
  {
    key: "grid",
    label: "Lattice",
    blurb: "A square spiral out from the center: even ground, no hierarchy.",
    curve: 0,
  },
  {
    key: "arc",
    label: "Arc",
    blurb: "Each project takes one arc line; projects stack vertically.",
    curve: 0.85,
  },
];
export const ARRANGE_BY_KEY: Record<Arrangement, ArrangementSpec> = Object.fromEntries(
  ARRANGEMENTS.map((a) => [a.key, a]),
) as Record<Arrangement, ArrangementSpec>;
export const ARRANGE_CENTER: Record<
  Arrangement,
  {
    x: number;
    y: number;
  }
> = {
  weave: { x: 0, y: 0 },
  shells: { x: 0, y: 0 },
  orchestra: { x: 0, y: 90 },
  force: { x: 0, y: 0 },
  layered: { x: 0, y: 0 },
  circular: { x: 0, y: 0 },
  grid: { x: 0, y: 0 },
  arc: { x: 0, y: 60 },
};
export const ARRANGE_ZOOM: Record<Arrangement, number> = {
  weave: 1,
  shells: 1,
  orchestra: 1.2,
  force: 1,
  layered: 1,
  circular: 1,
  grid: 1,
  arc: 1.1,
};
export const ARRANGE_OPTIONS: Arrangement[] = ARRANGEMENTS.map(({ key }) => key);
export const ARRANGE_KEY = "om-arrange";
const SEED_KEY = "om-arrange-seed";
export function readArrangement(): Arrangement {
  try {
    const saved = localStorage.getItem(ARRANGE_KEY);
    if (saved && ARRANGE_OPTIONS.some((k) => k === saved)) return saved as Arrangement;
  } catch {}
  return "orchestra";
}
export function readSeed(): number {
  try {
    const saved = Number(localStorage.getItem(SEED_KEY));
    if (Number.isInteger(saved) && saved > 0) return saved;
    const fresh = Math.floor(Math.random() * 2 ** 31) || 7;
    localStorage.setItem(SEED_KEY, String(fresh));
    return fresh;
  } catch {
    return 7;
  }
}
function mulberry32(a: number): () => number {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function titleStem(title: string): string | null {
  const m = title.trim().match(/^(.*?)[\s\-–—·:#]*\d+$/);
  if (!m) return null;
  const cut = m[1]!.trim();
  return cut.length >= 3 ? cut : null;
}
interface Ringed {
  node: SpaceNode;
  depth: number;
  idx: number;
  count: number;
}
export type SemanticBand = "core" | "goals" | "projects" | "tasks" | "finished" | "notes" | "phantoms";
export const SEMANTIC_BANDS: readonly SemanticBand[] = [
  "core",
  "goals",
  "projects",
  "tasks",
  "finished",
  "notes",
  "phantoms",
];
export function semanticBand(node: SpaceNode): SemanticBand {
  if (node.tier === "center") return "core";
  if (node.tier === "moon") return "goals";
  if (node.isFolder) return "projects";
  if (node.isTask) return node.status === "done" ? "finished" : "tasks";
  if (node.tier === "phantom") return "phantoms";
  return "notes";
}
function semanticRank(node: SpaceNode): number {
  return SEMANTIC_BANDS.indexOf(semanticBand(node));
}
function projectMembership(layout: SpaceLayout): Map<string, string> {
  const folders = new Set(layout.nodes.filter((node) => node.isFolder).map((node) => node.id));
  const projectOf = new Map<string, string>();
  for (const folder of folders) projectOf.set(folder, folder);
  for (const edge of layout.edges) {
    const folder = folders.has(edge.a) ? edge.a : folders.has(edge.b) ? edge.b : null;
    if (!folder) continue;
    const member = edge.a === folder ? edge.b : edge.a;
    if (!folders.has(member)) projectOf.set(member, folder);
  }
  return projectOf;
}
function ringify(layout: SpaceLayout): Ringed[] {
  const structural = new Map<string, string[]>();
  const relatedAdj = new Map<string, string[]>();
  for (const e of layout.edges) {
    const bag = e.type === "related" ? relatedAdj : structural;
    (bag.get(e.a) ?? bag.set(e.a, []).get(e.a)!).push(e.b);
    (bag.get(e.b) ?? bag.set(e.b, []).get(e.b)!).push(e.a);
  }
  const depth = new Map<string, number>([["center", 0]]);
  const queue = ["center"];
  while (queue.length > 0) {
    const id = queue.shift()!;
    const d = depth.get(id)!;
    for (const next of structural.get(id) ?? []) {
      if (!depth.has(next)) {
        depth.set(next, d + 1);
        queue.push(next);
      }
    }
  }
  const wave = [...depth.keys()].sort((a, b) => depth.get(a)! - depth.get(b)!);
  while (wave.length > 0) {
    const id = wave.shift()!;
    const d = depth.get(id)!;
    for (const bag of [relatedAdj, structural]) {
      for (const next of bag.get(id) ?? []) {
        if (!depth.has(next)) {
          depth.set(next, d + 1);
          wave.push(next);
        }
      }
    }
  }
  let deepest = 0;
  for (const d of depth.values()) deepest = Math.max(deepest, d);
  const orphanDepth = deepest + 1;
  const ringed: Ringed[] = layout.nodes.map((node) => ({
    node,
    depth: node.id === "center" ? 0 : (depth.get(node.id) ?? orphanDepth),
    idx: 0,
    count: 1,
  }));
  const rings = new Map<number, Ringed[]>();
  for (const r of ringed) {
    (rings.get(r.depth) ?? rings.set(r.depth, []).get(r.depth)!).push(r);
  }
  for (const ring of rings.values()) {
    ring.sort((a, b) => Math.atan2(a.node.ty, a.node.tx) - Math.atan2(b.node.ty, b.node.tx));
    ring.forEach((r, i) => {
      r.idx = i;
      r.count = ring.length;
    });
  }
  return ringed;
}
const TAU = Math.PI * 2;
const PITCH = 26;
const BAND_AIR = 22;
function widestOf(members: Ringed[], fallback: number): number {
  return members.length ? Math.max(...members.map((m) => footprint(m.node))) : fallback;
}
export function applyArrangement(layout: SpaceLayout, mode: Arrangement, seed: number): void {
  seatArrangement(layout, mode, seed);
  enforceSpacing(layout);
  remeasure(layout);
}
function remeasure(layout: SpaceLayout): void {
  let far = 0;
  for (const node of layout.nodes) {
    const d = Math.hypot(node.tx, node.ty);
    if (d > far) far = d;
  }
  layout.extent = Math.max(240, far + 160);
}
function seatArrangement(layout: SpaceLayout, mode: Arrangement, seed: number): void {
  if (mode === "weave") return;
  const ringed = ringify(layout);
  const maxDepth = Math.max(1, ...ringed.map((r) => r.depth));
  if (mode === "shells") {
    const core = ringed.find((r) => r.node.tier === "center");
    if (core) seat(core.node, 0, 0);
    let radius = 0;
    let previousFootprint = core ? footprint(core.node) : footprint(ringed[0]!.node);
    for (let rank = 1; rank < SEMANTIC_BANDS.length; rank++) {
      const members = ringed
        .filter((r) => semanticRank(r.node) === rank)
        .sort((a, b) => Math.atan2(a.node.ty, a.node.tx) - Math.atan2(b.node.ty, b.node.tx));
      let at = 0;
      let sub = 0;
      while (at < members.length) {
        const f = widestOf(members.slice(at), 12);
        const nextRadius = radius + clearance(previousFootprint, f) + BAND_AIR;
        const pitch = clearance(f, f);
        const capacity = Math.max(1, Math.floor((TAU * nextRadius) / pitch));
        const row = members.slice(at, at + capacity);
        const R = Math.max(nextRadius, (row.length * pitch) / TAU);
        row.forEach((r, i) => {
          const a = (i / row.length) * TAU - Math.PI / 2 + rank * 0.31 + sub * 0.17;
          seat(r.node, R * Math.cos(a), R * Math.sin(a));
        });
        radius = R;
        previousFootprint = f;
        at += row.length;
        sub += 1;
      }
    }
    return;
  }
  if (mode === "orchestra") {
    const pod = { x: 0, y: 240 };
    const FAN = (150 * Math.PI) / 180;
    const wikiDeg = new Map<string, number>();
    for (const e of layout.edges) {
      if (e.type !== "wiki") continue;
      wikiDeg.set(e.a, (wikiDeg.get(e.a) ?? 0) + 1);
      wikiDeg.set(e.b, (wikiDeg.get(e.b) ?? 0) + 1);
    }
    const bearingOf = (r: Ringed) => Math.atan2(r.node.ty, r.node.tx);
    const occupied = ringed
      .filter((r) => r.depth !== 0)
      .map(bearingOf)
      .sort((a, b) => a - b);
    let cut = -Math.PI;
    let widestGap = -1;
    for (let i = 0; i < occupied.length; i++) {
      const here = occupied[i]!;
      const next = i + 1 < occupied.length ? occupied[i + 1]! : occupied[0]! + TAU;
      if (next - here > widestGap) {
        widestGap = next - here;
        cut = next;
      }
    }
    const range = Math.max(1e-6, TAU - Math.max(0, widestGap));
    const fanOf = (b: number) => {
      let u = b - cut;
      while (u < 0) u += TAU;
      return -Math.PI / 2 - FAN / 2 + (Math.min(u, range) / range) * FAN;
    };
    const byId = new Map(ringed.map((r) => [r.node.id, r]));
    const RANK = {
      project: 4,
      goal: 3,
      wiki: 2,
      spoke: 1,
      related: 0,
      "spark-source": 0,
    } as const;
    const neigh = new Map<
      string,
      {
        id: string;
        rank: number;
      }[]
    >();
    for (const e of layout.edges) {
      const rank = RANK[e.type] ?? 0;
      (neigh.get(e.a) ?? neigh.set(e.a, []).get(e.a)!).push({ id: e.b, rank });
      (neigh.get(e.b) ?? neigh.set(e.b, []).get(e.b)!).push({ id: e.a, rank });
    }
    const parentOf = new Map<string, string>();
    const children = new Map<string, string[]>();
    for (const r of ringed) {
      if (r.depth === 0) continue;
      const ups = (neigh.get(r.node.id) ?? []).filter(
        (n) => (byId.get(n.id)?.depth ?? Infinity) === r.depth - 1,
      );
      if (ups.length === 0) continue;
      ups.sort(
        (a, b) =>
          b.rank - a.rank ||
          (wikiDeg.get(b.id) ?? 0) - (wikiDeg.get(a.id) ?? 0) ||
          (a.id < b.id ? -1 : 1),
      );
      const parent = ups[0]!.id;
      parentOf.set(r.node.id, parent);
      (children.get(parent) ?? children.set(parent, []).get(parent)!).push(r.node.id);
    }
    const weight = new Map<string, number>();
    const weigh = (id: string): number => {
      const kids = children.get(id) ?? [];
      const w = kids.length === 0 ? 1 : kids.reduce((sum, kid) => sum + weigh(kid), 0);
      weight.set(id, w);
      return w;
    };
    weigh("center");
    const angleOf = new Map<string, number>();
    const assign = (id: string, from: number, to: number) => {
      const kids = (children.get(id) ?? [])
        .map((kid) => byId.get(kid)!)
        .sort((a, b) => fanOf(bearingOf(a)) - fanOf(bearingOf(b)));
      const total = kids.reduce((sum, kid) => sum + (weight.get(kid.node.id) ?? 1), 0);
      let at = from;
      for (const kid of kids) {
        const w = ((weight.get(kid.node.id) ?? 1) / Math.max(1, total)) * (to - from);
        angleOf.set(kid.node.id, at + w / 2);
        assign(kid.node.id, at, at + w);
        at += w;
      }
    };
    assign("center", -Math.PI / 2 - FAN / 2, -Math.PI / 2 + FAN / 2);
    const seatAngle = (r: Ringed) => angleOf.get(r.node.id) ?? fanOf(bearingOf(r));
    const levels = new Map<number, Ringed[]>();
    const moonsHere: Ringed[] = [];
    const bodies: Ringed[] = [];
    let coreF = nodeFootprint(5, { core: true, labelled: true });
    for (const r of ringed) {
      if (r.depth === 0) {
        seat(r.node, pod.x, pod.y);
        coreF = footprint(r.node);
        continue;
      }
      if (r.node.tier === "moon") {
        moonsHere.push(r);
        continue;
      }
      bodies.push(r);
    }
    const seriesOf = new Map<string, string>();
    {
      const byStem = new Map<string, Ringed[]>();
      for (const r of bodies) {
        const cut = titleStem(r.node.title);
        if (!cut) continue;
        const group = `${semanticRank(r.node)}:${cut}`;
        (byStem.get(group) ?? byStem.set(group, []).get(group)!).push(r);
      }
      for (const [group, members] of byStem) {
        if (members.length < 2) continue;
        for (const r of members) seriesOf.set(r.node.id, group);
      }
    }
    const seriesLevel = new Map<string, number>();
    for (const r of bodies) {
      const cut = seriesOf.get(r.node.id);
      if (!cut) continue;
      const loose = (wikiDeg.get(r.node.id) ?? 0) === 0;
      const mine = loose ? maxDepth + 1 : r.depth;
      seriesLevel.set(cut, Math.min(seriesLevel.get(cut) ?? mine, mine));
    }
    const seriesAngle = new Map<string, number>();
    {
      const sum = new Map<
        string,
        {
          total: number;
          n: number;
        }
      >();
      for (const r of bodies) {
        const cut = seriesOf.get(r.node.id);
        if (!cut) continue;
        const acc = sum.get(cut) ?? { total: 0, n: 0 };
        acc.total += seatAngle(r);
        acc.n += 1;
        sum.set(cut, acc);
      }
      for (const [cut, acc] of sum) seriesAngle.set(cut, acc.total / acc.n);
    }
    const wantAngle = (r: Ringed) => {
      const cut = seriesOf.get(r.node.id);
      return (cut ? seriesAngle.get(cut) : undefined) ?? seatAngle(r);
    };
    for (const r of bodies) {
      const cut = seriesOf.get(r.node.id);
      const loose = (wikiDeg.get(r.node.id) ?? 0) === 0;
      const localLevel = cut ? seriesLevel.get(cut)! : loose ? maxDepth + 1 : r.depth;
      const level = semanticRank(r.node) * 1000 + localLevel;
      (levels.get(level) ?? levels.set(level, []).get(level)!).push(r);
    }
    const MAX_ARC = 36;
    const LAYER_GAP = 30;
    const LEVEL_GAP = 80;
    let base = 100;
    {
      const AIR = BAND_AIR;
      let rAt = 0;
      let fAt = coreF;
      const arcNeed = (members: Ringed[], f: number) =>
        members.length > 1 ? (members.length * clearance(f, f)) / FAN : 0;
      const ringOut = (members: Ringed[], f: number) => {
        const R = Math.max(rAt + clearance(fAt, f) + AIR, arcNeed(members, f));
        rAt = R;
        fAt = f;
        return R;
      };
      const orbit = (members: Ringed[], R: number, f: number) => {
        const pitchA = clearance(f, f) / R;
        const pos = members.map((r) => ({ r, a: fanOf(bearingOf(r)) })).sort((x, y) => x.a - y.a);
        for (let i = 1; i < pos.length; i++) {
          if (pos[i]!.a - pos[i - 1]!.a < pitchA) pos[i]!.a = pos[i - 1]!.a + pitchA;
        }
        for (const { r, a } of pos) {
          seat(r.node, pod.x + R * Math.cos(a), pod.y + R * Math.sin(a));
        }
      };
      for (const band of [moonsHere]) {
        if (!band.length) continue;
        const f = widestOf(band, 20);
        orbit(band, ringOut(band, f), f);
      }
      base = Math.max(100, rAt + clearance(fAt, widestOf(bodies, 12)) + AIR);
    }
    for (const key of [...levels.keys()].sort((a, b) => a - b)) {
      const members = levels.get(key)!;
      members.sort(
        (a, b) =>
          wantAngle(a) - wantAngle(b) ||
          (seriesOf.get(a.node.id) ?? "").localeCompare(seriesOf.get(b.node.id) ?? "") ||
          a.node.title.localeCompare(b.node.title, undefined, {
            numeric: true,
          }),
      );
      const widest = Math.max(...members.map((r) => r.node.r));
      const rowPitch = Math.max(PITCH, (2 * widest + 1) * 3 + 8);
      const arcs = Math.ceil(members.length / MAX_ARC);
      const chunk = Math.ceil(members.length / arcs);
      let reach = base;
      for (let k = 0; k < arcs; k++) {
        const row = members.slice(k * chunk, (k + 1) * chunk);
        const n = row.length;
        if (n === 0) continue;
        const R = Math.max(base, (n * rowPitch) / FAN) + k * LAYER_GAP;
        reach = Math.max(reach, R);
        const pitchA = rowPitch / R;
        const pos = row.map((r) => wantAngle(r));
        for (let i = 1; i < n; i++) {
          const mine = seriesOf.get(row[i]!.node.id);
          const prev = seriesOf.get(row[i - 1]!.node.id);
          const together = mine !== undefined && mine === prev;
          const step = together ? pitchA : pitchA * 1.6;
          pos[i] = Math.max(pos[i]!, pos[i - 1]! + step);
        }
        const edge = -Math.PI / 2 + FAN / 2;
        for (let i = n - 1; i >= 0; i--) {
          const cap = edge - (n - 1 - i) * pitchA;
          if (pos[i]! > cap) pos[i] = cap;
          else break;
        }
        row.forEach((r, i) => {
          const a = pos[i]!;
          seat(r.node, pod.x + R * Math.cos(a), pod.y + R * Math.sin(a));
        });
      }
      base = reach + LEVEL_GAP;
    }
    return;
  }
  if (mode === "layered") {
    const LINE_CAP = 24;
    const ROW = 78;
    const SUB = 118;
    const GAP = 250;
    const kin = new Map<string, string[]>();
    for (const e of layout.edges) {
      if (e.type !== "wiki") continue;
      (kin.get(e.a) ?? kin.set(e.a, []).get(e.a)!).push(e.b);
      (kin.get(e.b) ?? kin.set(e.b, []).get(e.b)!).push(e.a);
    }
    const seriesOf = new Map<string, string>();
    {
      const byStem = new Map<string, typeof ringed>();
      for (const r of ringed) {
        if (r.node.tier === "moon") continue;
        const cut = titleStem(r.node.title);
        if (!cut) continue;
        const group = `${semanticRank(r.node)}:${cut}`;
        (byStem.get(group) ?? byStem.set(group, []).get(group)!).push(r);
      }
      for (const [group, members] of byStem) {
        if (members.length < 2) continue;
        for (const r of members) seriesOf.set(r.node.id, group);
      }
    }
    const seriesLevel = new Map<string, number>();
    for (const r of ringed) {
      const cut = seriesOf.get(r.node.id);
      if (!cut) continue;
      seriesLevel.set(cut, Math.min(seriesLevel.get(cut) ?? r.depth, r.depth));
    }
    const layerOf = (r: (typeof ringed)[number]) => {
      if (r.node.tier === "center") return 0;
      const group = seriesOf.get(r.node.id);
      const local = group ? seriesLevel.get(group)! : r.depth;
      return semanticRank(r.node) * 1000 + local;
    };
    const depthOf = new Map(ringed.map((r) => [r.node.id, layerOf(r)]));
    const seatOrder = new Map<string, number>();
    const moons = ringed.filter((r) => r.node.tier === "moon");
    interface Layer {
      key: number;
      members: typeof ringed;
    }
    const layers: Layer[] = [];
    const layerKeys = [...new Set(ringed.filter((r) => r.node.tier !== "moon").map(layerOf))].sort(
      (a, b) => a - b,
    );
    for (const key of layerKeys) {
      const members = ringed
        .filter((r) => layerOf(r) === key && r.node.tier !== "moon")
        .sort((a, b) => a.idx - b.idx);
      if (key > 0 && members.length) {
        const ownSeat = (r: (typeof ringed)[number]) => {
          const ups = (kin.get(r.node.id) ?? [])
            .map((id) => ({ id, layer: depthOf.get(id) ?? Infinity }))
            .filter((up) => up.layer < key);
          const nearest = Math.max(-Infinity, ...ups.map((up) => up.layer));
          const seats = ups
            .filter((up) => up.layer === nearest)
            .map((up) => up.id)
            .map((id) => seatOrder.get(id))
            .filter((n): n is number => n !== undefined);
          return seats.length ? Math.min(...seats) : Infinity;
        };
        const groupSeat = new Map<string, number>();
        for (const r of members) {
          const g = seriesOf.get(r.node.id);
          if (!g) continue;
          groupSeat.set(g, Math.min(groupSeat.get(g) ?? Infinity, ownSeat(r)));
        }
        const keyOf = (r: (typeof ringed)[number]) => {
          const g = seriesOf.get(r.node.id);
          return g ? groupSeat.get(g)! : ownSeat(r);
        };
        members.sort(
          (a, b) =>
            keyOf(a) - keyOf(b) ||
            (seriesOf.get(a.node.id) ?? "").localeCompare(seriesOf.get(b.node.id) ?? "") ||
            a.node.title.localeCompare(b.node.title, undefined, {
              numeric: true,
            }) ||
            a.idx - b.idx,
        );
      }
      members.forEach((r, i) => seatOrder.set(r.node.id, i));
      if (members.length || key === 0) layers.push({ key, members });
    }
    const packed = layers.map((L) => {
      const lines: (typeof L.members)[] = [];
      let line: typeof L.members = [];
      let i = 0;
      while (i < L.members.length) {
        const g = seriesOf.get(L.members[i]!.node.id);
        let j = i + 1;
        if (g) while (j < L.members.length && seriesOf.get(L.members[j]!.node.id) === g) j++;
        const size = j - i;
        if (line.length && line.length + size > LINE_CAP && size <= LINE_CAP) {
          lines.push(line);
          line = [];
        }
        for (let k = i; k < j; k++) {
          if (line.length >= LINE_CAP) {
            lines.push(line);
            line = [];
          }
          line.push(L.members[k]!);
        }
        i = j;
      }
      if (line.length) lines.push(line);
      return lines.length ? lines : [[]];
    });
    const coreF = footprint((ringed.find((r) => r.depth === 0) ?? ringed[0]!).node);
    let xAt = 0;
    let fAt = coreF;
    const colOut = (members: typeof ringed, fallback: number) => {
      const f = widestOf(members, fallback);
      const x = xAt + clearance(fAt, f) + BAND_AIR;
      xAt = x;
      fAt = f;
      return x;
    };
    const moonX = moons.length ? colOut(moons, 20) : 0;
    const widths = packed.map((lines) => (lines.length - 1) * SUB);
    const firstGap = Math.max(
      GAP,
      xAt + clearance(fAt, widestOf(layers[1]?.members ?? [], 12)) + BAND_AIR,
    );
    const gapAfter = (i: number) => (i === 0 ? firstGap : GAP);
    const total =
      widths.reduce((a, w) => a + w, 0) +
      layers.slice(0, -1).reduce((sum, _L, i) => sum + gapAfter(i), 0);
    let cursor = -total / 2;
    const centers: number[] = layers.map((_L, i) => {
      const c = cursor + widths[i]! / 2;
      cursor += widths[i]! + gapAfter(i);
      return c;
    });
    layers.forEach((_L, i) => {
      const lines = packed[i]!;
      lines.forEach((chunk, sub) => {
        const lx = centers[i]! + (sub - (lines.length - 1) / 2) * SUB;
        chunk.forEach((r, j) => {
          seat(r.node, lx, (j - (chunk.length - 1) / 2) * ROW);
        });
      });
    });
    const c0 = centers[0] ?? 0;
    const column = (members: typeof ringed, dx: number) => {
      members.forEach((r, j) => {
        seat(r.node, c0 + dx, (j - (members.length - 1) / 2) * ROW);
      });
    };
    column(moons, moonX);
    return;
  }
  if (mode === "circular") {
    const others = ringed.filter((r) => r.depth > 0).sort((a, b) => a.depth - b.depth || a.idx - b.idx);
    const R = Math.max(210, (others.length * PITCH) / TAU);
    others.forEach((r, i) => {
      const a = (i / others.length) * TAU - Math.PI / 2;
      seat(r.node, R * Math.cos(a), R * Math.sin(a));
    });
    const core = ringed.find((r) => r.depth === 0);
    if (core) seat(core.node, 0, 0);
    return;
  }
  if (mode === "grid") {
    const cell = 92;
    const ordered = [...ringed].sort((a, b) => a.depth - b.depth || a.idx - b.idx);
    const offsets: [number, number][] = [[0, 0]];
    let x = 0;
    let y = 0;
    let dx = 1;
    let dy = 0;
    let steps = 1;
    while (offsets.length < ordered.length) {
      for (let s = 0; s < 2 && offsets.length < ordered.length; s++) {
        for (let i = 0; i < steps && offsets.length < ordered.length; i++) {
          x += dx;
          y += dy;
          offsets.push([x, y]);
        }
        [dx, dy] = [-dy, dx];
      }
      steps++;
    }
    ordered.forEach((r, i) => {
      seat(r.node, offsets[i]![0] * cell, offsets[i]![1] * cell);
    });
    return;
  }
  if (mode === "arc") {
    const projectOf = projectMembership(layout);
    const core = ringed.find((r) => r.node.tier === "center");
    const material = ringed.filter((r) => r.node.tier !== "center");
    const folderRows = ringed
      .filter((r) => r.node.isFolder)
      .sort((a, b) => a.idx - b.idx || a.node.title.localeCompare(b.node.title));
    const groupIds = folderRows.map((r) => r.node.id);
    if (material.some((r) => !projectOf.has(r.node.id))) groupIds.push("@loose");
    interface ArcGroup {
      id: string;
      members: Ringed[];
    }
    const PROJECT_GAP = 150;
    const groups: ArcGroup[] = [];
    for (const id of groupIds) {
      const members = material
        .filter((r) => (projectOf.get(r.node.id) ?? "@loose") === id)
        .sort(
          (a, b) =>
            semanticRank(a.node) - semanticRank(b.node) ||
            a.depth - b.depth ||
            a.idx - b.idx ||
            a.node.title.localeCompare(b.node.title, undefined, {
              numeric: true,
            }),
        );
      if (!members.length) continue;
      groups.push({
        id,
        members,
      });
    }
    const spans = groups.map(({ members }) => {
      let width = 0;
      for (let i = 1; i < members.length; i++) {
        width += clearance(footprint(members[i - 1]!.node), footprint(members[i]!.node));
      }
      return width;
    });
    const half = Math.max(370, ...spans.map((width) => width / 2));
    const totalHeight = Math.max(0, groups.length - 1) * PROJECT_GAP;
    let y = 60 - totalHeight / 2;
    for (const [index, group] of groups.entries()) {
      const spare = (2 * half - spans[index]!) / Math.max(1, group.members.length - 1);
      let x = group.members.length === 1 ? 0 : -half;
      group.members.forEach((r, i) => {
        if (i) x += clearance(footprint(group.members[i - 1]!.node), footprint(r.node)) + spare;
        seat(r.node, x, y);
      });
      y += PROJECT_GAP;
    }
    if (core) seat(core.node, -half - 120, 60);
    return;
  }
  const rnd = mulberry32(seed);
  const pos = ringed.map(() => ({
    x: (rnd() - 0.5) * 400,
    y: (rnd() - 0.5) * 300,
  }));
  const coreIdx = ringed.findIndex((r) => r.depth === 0);
  const index = new Map(ringed.map((r, i) => [r.node.id, i]));
  const pairs = layout.edges
    .map((e) => [index.get(e.a), index.get(e.b)] as const)
    .filter((p): p is readonly [number, number] => p[0] !== undefined && p[1] !== undefined);
  const REP = 5200;
  const SPRING = 0.02;
  const REST = 95;
  const CENTER = 0.012;
  const iters = ringed.length > 150 ? 220 : 320;
  for (let it = 0; it < iters; it++) {
    const fx = pos.map(() => 0);
    const fy = pos.map(() => 0);
    for (let i = 0; i < pos.length; i++)
      for (let j = i + 1; j < pos.length; j++) {
        let dx = pos[i]!.x - pos[j]!.x;
        let dy = pos[i]!.y - pos[j]!.y;
        const d2 = dx * dx + dy * dy + 0.01;
        const d = Math.sqrt(d2);
        const f = REP / d2;
        dx /= d;
        dy /= d;
        fx[i]! += dx * f;
        fy[i]! += dy * f;
        fx[j]! -= dx * f;
        fy[j]! -= dy * f;
      }
    for (const [s, t] of pairs) {
      let dx = pos[t]!.x - pos[s]!.x;
      let dy = pos[t]!.y - pos[s]!.y;
      const d = Math.sqrt(dx * dx + dy * dy) + 0.01;
      const f = (d - REST) * SPRING;
      dx /= d;
      dy /= d;
      fx[s]! += dx * f;
      fy[s]! += dy * f;
      fx[t]! -= dx * f;
      fy[t]! -= dy * f;
    }
    for (let i = 0; i < pos.length; i++) {
      fx[i]! += (0 - pos[i]!.x) * CENTER;
      fy[i]! += (0 - pos[i]!.y) * CENTER;
      pos[i]!.x += Math.max(-14, Math.min(14, fx[i]!));
      pos[i]!.y += Math.max(-14, Math.min(14, fy[i]!));
    }
    if (coreIdx >= 0) {
      pos[coreIdx]!.x = 0;
      pos[coreIdx]!.y = 0;
    }
  }
  ringed.forEach((r, i) => {
    seat(r.node, pos[i]!.x, pos[i]!.y);
  });
}
function seat(node: SpaceNode, tx: number, ty: number): void {
  node.tx = tx;
  node.ty = ty;
}
const ALWAYS_LABELLED = new Set<SpaceNode["tier"]>(["center", "moon"]);
export function footprint(n: SpaceNode): number {
  return nodeFootprint(n.r, {
    core: n.tier === "center",
    labelled: ALWAYS_LABELLED.has(n.tier),
  });
}
export function enforceSpacing(layout: SpaceLayout): void {
  const nodes = [...layout.nodes].sort((a, b) => (a.id < b.id ? -1 : 1));
  const movable = (n: SpaceNode) => n.id !== "center" && !n.pinned;
  for (let iter = 0; iter < 48; iter++) {
    let worst = 0;
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i]!;
      for (let j = i + 1; j < nodes.length; j++) {
        const b = nodes[j]!;
        const need = clearance(footprint(a), footprint(b));
        let dx = b.tx - a.tx;
        let dy = b.ty - a.ty;
        if (Math.abs(dx) >= need || Math.abs(dy) >= need) continue;
        let d = Math.hypot(dx, dy);
        if (d >= need) continue;
        if (d < 1e-6) {
          const h = hashBearing(a.id + "·" + b.id);
          dx = Math.cos(h);
          dy = Math.sin(h);
          d = 1;
        } else {
          dx /= d;
          dy /= d;
        }
        const gap = need - d;
        worst = Math.max(worst, gap);
        const ma = movable(a);
        const mb = movable(b);
        if (ma && mb) {
          a.tx -= (dx * gap) / 2;
          a.ty -= (dy * gap) / 2;
          b.tx += (dx * gap) / 2;
          b.ty += (dy * gap) / 2;
        } else if (ma) {
          a.tx -= dx * gap;
          a.ty -= dy * gap;
        } else if (mb) {
          b.tx += dx * gap;
          b.ty += dy * gap;
        }
      }
    }
    if (worst < 0.5) break;
  }
}
function hashBearing(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return (Math.abs(h) % 628) / 100;
}
