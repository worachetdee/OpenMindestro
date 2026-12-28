import { canonicalCorpusEdges, type CorpusEdge, type CorpusGraph, type CorpusNote } from "@/lib/corpus";
import { projectRoot } from "@/lib/focus";
import type { Pin } from "@/lib/pins";
import { clearance, nodeFootprint } from "@/lib/pixel";
import { buildRelatedness } from "@/lib/relate";
export type SpaceTier = "center" | "moon" | "ring" | "fan" | "orphan" | "phantom";
export interface SpaceNode {
  id: string;
  noteId: string | null;

  title: string;
  tier: SpaceTier;
  isFolder?: boolean;
  memberCount?: number;
  isTask: boolean;
  status: "open" | "done" | null;
  depth?: number;
  r: number;
  opacity: number;
  tx: number;
  ty: number;
  pinned?: boolean;
}
export interface SpaceEdge {
  a: string;
  b: string;
  type: "spoke" | "wiki" | "goal" | "project" | "related";
  why: string;
}
export interface SpaceLayout {
  nodes: SpaceNode[];
  edges: SpaceEdge[];
  extent: number;
  linkedCount: number;
  pinnedCount: number;
  goalCount: number;
}
export interface LayoutInput {
  pins?: Map<string, Pin> | null;
  projectNodes?: boolean;
  projectRoots?: string[];
}
const label = (title: string) => title || "Untitled";
const MAX_DEPTH = 4;
const STEP = 70;
const PITCH = 0.72;
const SPAN_CAP = 2.4;
const WEDGE_LEAN = 0.25;
const MOON_LEAN = 0.18;
const MIN_APART = 52;
const MOON_SEP = 0.5;
export function buildSpaceLayout(graph: CorpusGraph, input: LayoutInput = {}): SpaceLayout {
  const projectMembers = new Map<string, string[]>();
  if (input.projectNodes) {
    for (const n of graph.notes) {
      if (!n.folder) continue;
      const root = projectRoot(n.folder);
      const list = projectMembers.get(root) ?? [];
      list.push(n.id);
      projectMembers.set(root, list);
    }
    for (const root of input.projectRoots ?? []) {
      if (!projectMembers.has(root)) projectMembers.set(root, []);
    }
    if (projectMembers.size > 0) {
      const projNotes: CorpusNote[] = [];
      const projEdges: CorpusEdge[] = [];
      const titleById = new Map(graph.notes.map((n) => [n.id, n.title]));
      for (const [root, members] of projectMembers) {
        projNotes.push({
          id: `folder:${root}`,
          kind: "note",
          title: root,
          content_md: members
            .map((m) => titleById.get(m) ?? "")
            .filter(Boolean)
            .join("\n"),
          task_status: null,
          word_count: 0,
          due_at: null,
          scheduled_at: null,
          scheduled_minutes: null,
          completed_at: null,
          day: null,
          folder: null,
          type_theme: null,
          is_goal: 0,
          priority: null,
          goal_id: null,
          tags: [],
          created_at: 0,
          updated_at: 0,
        });
        for (const m of members)
          projEdges.push({
            from: `folder:${root}`,
            to: m,
            kind: "project",
          });
      }
      graph = {
        ...graph,
        notes: [...graph.notes, ...projNotes],
        edges: [...graph.edges, ...projEdges],
      };
    }
  }
  const isProjectId = (id: string) => id.startsWith("folder:");
  const projectAnchorOf = new Map<string, string>();
  for (const [root, members] of projectMembers) {
    for (const member of members) projectAnchorOf.set(member, `folder:${root}`);
  }
  const authoredEdges = canonicalCorpusEdges(graph.edges);
  const notes = graph.notes;
  const pins = input.pins ?? new Map<string, Pin>();

  const titleOf = new Map(notes.map((n) => [n.id, label(n.title)]));
  const noteById = new Map(notes.map((note) => [note.id, note]));
  const rel = buildRelatedness(notes.map((n) => ({ id: n.id, text: `${n.title}\n${n.content_md}` })));
  const wikiDeg = new Map<string, number>();
  for (const e of authoredEdges) {
    if (e.kind !== "wiki") continue;
    wikiDeg.set(e.from, (wikiDeg.get(e.from) ?? 0) + 1);
    wikiDeg.set(e.to, (wikiDeg.get(e.to) ?? 0) + 1);
  }
  const folderMembers = new Map<string, string[]>();
  if (!input.projectNodes) {
    for (const n of notes) {
      if (!n.folder || n.is_goal === 1) continue;
      const list = folderMembers.get(n.folder) ?? [];
      list.push(n.id);
      folderMembers.set(n.folder, list);
    }
  }
  const folderTies: Array<{
    from: string;
    to: string;
    kind: "related";
  }> = [];
  const tieFolder = new Map<string, string>();
  const tieKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  for (const [name, members] of folderMembers) {
    if (members.length < 2) continue;
    const anchors = members.filter((m) => (wikiDeg.get(m) ?? 0) > 0);
    for (const m of members) {
      if ((wikiDeg.get(m) ?? 0) > 0) continue;
      const pool = (anchors.length > 0 ? anchors : members).filter((x) => x !== m);
      let best: string | null = null;
      let bestScore = -1;
      for (const c of pool) {
        const score = rel.sim(m, c);
        if (score > bestScore) {
          bestScore = score;
          best = c;
        }
      }
      if (best) {
        folderTies.push({ from: m, to: best, kind: "related" });
        tieFolder.set(tieKey(m, best), name);
      }
    }
    const SPINE_MAX_MEMBERS = 24;
    if (anchors.length > 1 && members.length <= SPINE_MAX_MEMBERS) {
      const principal = [...anchors].sort(
        (a, b) => (wikiDeg.get(b) ?? 0) - (wikiDeg.get(a) ?? 0) || a.localeCompare(b),
      )[0]!;
      for (const anchor of anchors) {
        if (anchor === principal) continue;
        const key = tieKey(anchor, principal);
        if (tieFolder.has(key)) continue;
        if (
          authoredEdges.some(
            (e) =>
              (e.from === anchor && e.to === principal) || (e.from === principal && e.to === anchor),
          )
        )
          continue;
        folderTies.push({
          from: anchor,
          to: principal,
          kind: "related",
        });
        tieFolder.set(key, name);
      }
    }
  }
  const graphEdges = [...authoredEdges, ...folderTies];
  const moons = notes.filter((n) => n.is_goal === 1);
  const moonIds = new Set(moons.map((n) => n.id));
  const deg = new Map<string, number>();
  const neighbors = new Map<string, Set<string>>();
  const bump = (id: string) => deg.set(id, (deg.get(id) ?? 0) + 1);
  const addNeighbor = (a: string, b: string) => {
    const set = neighbors.get(a) ?? new Set<string>();
    set.add(b);
    neighbors.set(a, set);
  };
  for (const edge of graphEdges) {
    bump(edge.from);
    bump(edge.to);
    addNeighbor(edge.from, edge.to);
    addNeighbor(edge.to, edge.from);
  }
  for (const phantom of graph.phantoms) {
    for (const source of phantom.from) bump(source);
  }
  const linked = notes.filter(
    (n) => ((deg.get(n.id) ?? 0) > 0 || isProjectId(n.id)) && !moonIds.has(n.id),
  );
  const orphans = notes.filter(
    (n) => (deg.get(n.id) ?? 0) === 0 && !isProjectId(n.id) && !moonIds.has(n.id),
  );
  const ordTitle = (id: string) => (titleOf.get(id) ?? "").toLowerCase();
  const ord = (a: string, b: string): number => {
    const w = (wikiDeg.get(a) ?? 0) - (wikiDeg.get(b) ?? 0);
    if (w !== 0) return w;
    const d = (deg.get(a) ?? 0) - (deg.get(b) ?? 0);
    if (d !== 0) return d;
    const ta = ordTitle(a);
    const tb = ordTitle(b);
    if (ta !== tb) return ta < tb ? 1 : -1;
    return a < b ? 1 : a > b ? -1 : 0;
  };
  const anchorOf = new Map<string, string>();
  for (const note of linked) {
    const projectAnchor = projectAnchorOf.get(note.id);
    let best = isProjectId(note.id)
      ? note.id
      : projectAnchor && neighbors.get(note.id)?.has(projectAnchor)
        ? projectAnchor
        : note.id;
    if (best === note.id && !isProjectId(note.id)) {
      for (const nb of neighbors.get(note.id) ?? []) {
        if (moonIds.has(nb)) continue;
        if (ord(nb, best) > 0) best = nb;
      }
    }
    anchorOf.set(note.id, best);
  }
  const resolveAnchor = (id: string): string => {
    let current = id;
    for (let i = 0; i < 10; i++) {
      const next = anchorOf.get(current) ?? current;
      if (next === current) return current;
      current = next;
    }
    return current;
  };
  const ringIds = linked
    .filter((n) => resolveAnchor(n.id) === n.id)
    .map((n) => n.id)
    .sort((a, b) => (deg.get(b) ?? 0) - (deg.get(a) ?? 0) || a.localeCompare(b));
  const ring = rel.order(ringIds);
  const clusterSize = new Map<string, number>();
  for (const m of linked) {
    const a = resolveAnchor(m.id);
    if (a !== m.id) clusterSize.set(a, (clusterSize.get(a) ?? 0) + 1);
  }
  const R_BASE = 210;
  const SHELL_GAP = 250;
  const shellR = (level: number) => R_BASE + level * SHELL_GAP;
  const importance = (id: string) => (clusterSize.get(id) ?? 0) * 2 + (deg.get(id) ?? 0);
  const levelOf = new Map<string, number>();
  {
    const ranked = [...ring].sort((a, b) => importance(b) - importance(a) || a.localeCompare(b));
    let level = 0;
    let seated = 0;
    for (const id of ranked) {
      const cap = Math.max(3, Math.floor((Math.PI * 2 * shellR(level)) / 340));
      if (seated >= cap) {
        level++;
        seated = 0;
      }
      levelOf.set(id, level);
      seated++;
    }
  }
  const hubJag = (str: string) => {
    let h = 5;
    for (let i = 0; i < str.length; i++) h = (h * 33 + str.charCodeAt(i)) | 0;
    return ((Math.abs(h) % 1000) / 500 - 1) * 16;
  };
  const radiusOf = (id: string) => shellR(levelOf.get(id) ?? 0) + hubJag(id);
  const maxHubR = ring.length ? Math.max(...ring.map((id) => shellR(levelOf.get(id) ?? 0))) : R_BASE;
  const weights = ring.map((id) => 4 + (clusterSize.get(id) ?? 0));
  const totalW = weights.reduce((a, b) => a + b, 0) || 1;
  const rawSlots = ring.map((id, i) => {
    const proportional = (weights[i]! / totalW) * Math.PI * 2;
    const linearNeed = (clusterSize.get(id) ?? 0) > 0 ? 340 : 170;
    return Math.max(proportional, linearNeed / radiusOf(id));
  });
  const slotScale = (Math.PI * 2) / (rawSlots.reduce((a, b) => a + b, 0) || 1);
  const seats = new Map<
    string,
    {
      angle: number;
      slot: number;
    }
  >();
  {
    let acc = 0;
    ring.forEach((id, i) => {
      const ww = rawSlots[i]! * slotScale;
      seats.set(id, { angle: acc + ww / 2, slot: ww });
      acc += ww;
    });
    const first = ring[0] ? seats.get(ring[0])!.angle : 0;
    for (const st of seats.values()) st.angle += -Math.PI / 2 - first;
  }
  const RO = maxHubR + STEP * 3 + 90;
  const ORPHAN_GAP = 110;
  const F_CORE = nodeFootprint(5, { core: true, labelled: true });
  const BAND_AIR = 22;
  const F_MOON = nodeFootprint(3, { labelled: true });
  const RM = Math.max(
    clearance(F_CORE, F_MOON) + BAND_AIR,
    moons.length > 1 ? clearance(F_MOON, F_MOON) / MOON_SEP : 0,
  );
  const nodes: SpaceNode[] = [];
  const edges: SpaceEdge[] = [];
  nodes.push({
    id: "center",
    noteId: null,
    title: "you",
    tier: "center",
    isTask: false,
    status: null,
    r: 5,
    opacity: 1,
    tx: 0,
    ty: 0,
  });
  const moonPos = new Map<
    string,
    {
      x: number;
      y: number;
    }
  >();
  const moonRing = rel.order(moons.map((m) => m.id).sort());
  const moonSeats = moonRing.map((id, i) => {
    const fallback = -Math.PI / 2 + ((i + 0.5) * Math.PI * 2) / Math.max(moonRing.length, 1);
    let sx = 0;
    let sy = 0;
    let hits = 0;
    for (const nb of neighbors.get(id) ?? []) {
      const seat = seats.get(resolveAnchor(nb));
      if (!seat) continue;
      sx += Math.cos(seat.angle);
      sy += Math.sin(seat.angle);
      hits += 1;
    }
    if (hits > 0) return { id, angle: Math.atan2(sy, sx) };
    let bestAngle: number | undefined;
    let bestSim = 0.12;
    for (const [hubId, seat] of seats) {
      const sim = rel.sim(id, hubId);
      if (sim > bestSim) {
        bestSim = sim;
        bestAngle = seat.angle;
      }
    }
    return { id, angle: bestAngle ?? fallback };
  });
  moonSeats.sort((a, b) => a.angle - b.angle);
  for (let i = 1; i < moonSeats.length; i++) {
    if (moonSeats[i]!.angle - moonSeats[i - 1]!.angle < MOON_SEP) {
      moonSeats[i]!.angle = moonSeats[i - 1]!.angle + MOON_SEP;
    }
  }
  moonSeats.forEach(({ id, angle }) => {
    moonPos.set(id, { x: Math.cos(angle) * RM, y: Math.sin(angle) * RM });
    const note = noteById.get(id)!;
    nodes.push({
      id,
      noteId: id,
      title: label(note.title),
      tier: "moon",
      isTask: note.kind === "task",
      status: note.task_status,
      r: 3,
      opacity: 1,
      tx: Math.cos(angle) * RM,
      ty: Math.sin(angle) * RM,
    });
    edges.push({
      a: "center",
      b: id,
      type: "spoke",
      why: `goal. ${titleOf.get(id)}`,
    });
  });
  const angleOf = new Map<string, number>();
  ring.forEach((id) => {
    const angle = seats.get(id)!.angle;
    angleOf.set(id, angle);
    const note = noteById.get(id)!;
    nodes.push({
      id,
      noteId: id,
      title: label(note.title),
      tier: "ring",
      isTask: note.kind === "task",
      status: note.task_status,
      r: Math.min(5, 2 + Math.floor((wikiDeg.get(id) ?? 0) / 4)),
      opacity: 1,
      tx: Math.cos(angle) * radiusOf(id),
      ty: Math.sin(angle) * radiusOf(id),
    });
    edges.push({ a: "center", b: id, type: "spoke", why: "" });
  });
  const clusterOf = new Map<string, string[]>();
  for (const note of linked) {
    const anchor = resolveAnchor(note.id);
    if (anchor === note.id) continue;
    const members = clusterOf.get(anchor) ?? [];
    members.push(note.id);
    clusterOf.set(anchor, members);
  }
  const hubOf = new Map<string, string>();
  for (const [anchor, members] of clusterOf) {
    hubOf.set(anchor, anchor);
    for (const m of members) hubOf.set(m, anchor);
  }
  interface TreeNode {
    id: string;
    children: TreeNode[];
    depth: number;
    parent: string;
    leaves: number;
  }
  const jag = (str: string, salt: number) => {
    let h = salt;
    for (let i = 0; i < str.length; i++) h = (h * 33 + str.charCodeAt(i)) | 0;
    return (Math.abs(h) % 1000) / 500 - 1;
  };
  const lerpAngle = (from: number, to: number, t: number) => {
    let d = to - from;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return from + d * t;
  };
  const placedBranch = new Map<
    string,
    {
      x: number;
      y: number;
    }
  >();
  for (const [hub, members] of clusterOf) {
    const hubAngle = angleOf.get(hub);
    const seat = seats.get(hub);
    if (hubAngle === undefined || !seat) continue;
    const memberSet = new Set(members);
    const parentOf = new Map<string, string>();
    const depthOf = new Map<string, number>();
    let frontier = [hub];
    let depth = 0;
    const seen = new Set<string>([hub]);
    if (isProjectId(hub)) {
      const unvisited = new Set(members);
      while (unvisited.size > 0) {
        const start = unvisited.values().next().value as string;
        const comp: string[] = [];
        const stack = [start];
        unvisited.delete(start);
        while (stack.length > 0) {
          const u = stack.pop()!;
          comp.push(u);
          for (const v of neighbors.get(u) ?? []) {
            if (!unvisited.has(v)) continue;
            unvisited.delete(v);
            stack.push(v);
          }
        }
        const compRoot = comp.sort((a, b) => ord(b, a))[0]!;
        parentOf.set(compRoot, hub);
        depthOf.set(compRoot, 1);
        seen.add(compRoot);
      }
      frontier = [...seen].filter((id) => id !== hub);
      depth = 1;
    }
    while (frontier.length > 0 && seen.size <= members.length + 1) {
      depth++;
      const discovered = new Map<string, string[]>();
      for (const u of frontier) {
        for (const v of neighbors.get(u) ?? []) {
          if (!memberSet.has(v) || seen.has(v)) continue;
          const cands = discovered.get(v) ?? [];
          cands.push(u);
          discovered.set(v, cands);
        }
      }
      const next: string[] = [];
      for (const [v, cands] of discovered) {
        const parent = cands.sort((a, b) => rel.sim(v, b) - rel.sim(v, a) || a.localeCompare(b))[0]!;
        parentOf.set(v, parent);
        depthOf.set(v, Math.min(depth, MAX_DEPTH));
        seen.add(v);
        next.push(v);
      }
      frontier = next;
    }
    for (const m of members) {
      if (!parentOf.has(m)) {
        parentOf.set(m, hub);
        depthOf.set(m, 1);
      }
    }
    const treeOf = new Map<string, TreeNode>();
    const root: TreeNode = { id: hub, children: [], depth: 0, parent: hub, leaves: 0 };
    treeOf.set(hub, root);
    for (const m of members) {
      treeOf.set(m, {
        id: m,
        children: [],
        depth: depthOf.get(m)!,
        parent: parentOf.get(m)!,
        leaves: 0,
      });
    }
    for (const m of members) {
      const t = treeOf.get(m)!;
      (treeOf.get(t.parent) ?? root).children.push(t);
    }
    const countLeaves = (t: TreeNode): number => {
      t.leaves = t.children.length === 0 ? 1 : t.children.reduce((s, c) => s + countLeaves(c), 0);
      return t.leaves;
    };
    countLeaves(root);
    const place = (t: TreeNode, px: number, py: number, dir: number, a0: number, a1: number) => {
      const kids = [...t.children].sort(
        (x, y) => rel.sim(t.id, y.id) - rel.sim(t.id, x.id) || x.id.localeCompare(y.id),
      );
      if (kids.length === 0) return;
      const total = kids.reduce((s, k) => s + k.leaves, 0) || 1;
      const wedge = a1 - a0;
      const span = kids.length > 1 ? Math.min(SPAN_CAP, PITCH * (kids.length - 1)) : 0;
      let a = a0;
      kids.forEach((kid, i) => {
        const w = (kid.leaves / total) * wedge;
        const fan = kids.length > 1 ? (i / (kids.length - 1) - 0.5) * span : 0;
        const wedgeBearing = a + w / 2;
        let dirK = lerpAngle(dir + fan, wedgeBearing, WEDGE_LEAN);
        for (const nb of neighbors.get(kid.id) ?? []) {
          const moon = moonPos.get(nb);
          if (!moon) continue;
          dirK = lerpAngle(dirK, Math.atan2(moon.y - py, moon.x - px), MOON_LEAN);
        }
        dirK += jag(kid.id, 7) * 0.09;
        const step = STEP + jag(kid.id, 13) * 10;
        const kx = px + Math.cos(dirK) * step;
        const ky = py + Math.sin(dirK) * step;
        placedBranch.set(kid.id, { x: kx, y: ky });
        place(kid, kx, ky, dirK, a, a + w);
        a += w;
      });
    };
    place(
      root,
      Math.cos(hubAngle) * radiusOf(hub),
      Math.sin(hubAngle) * radiusOf(hub),
      hubAngle,
      hubAngle - seat.slot * 0.47,
      hubAngle + seat.slot * 0.47,
    );
    for (const m of members) {
      const at = placedBranch.get(m)!;
      const note = noteById.get(m)!;
      const t = treeOf.get(m)!;
      nodes.push({
        id: m,
        noteId: m,
        title: label(note.title),
        tier: "fan",
        isTask: note.kind === "task",
        status: note.task_status,
        depth: t.depth,
        r: Math.min(3, (note.kind === "task" ? 2 : 1) + Math.floor((wikiDeg.get(note.id) ?? 0) / 8)),
        opacity: 1,
        tx: at.x,
        ty: at.y,
      });
    }
  }
  const placedAt = new Map(nodes.map((nd) => [nd.id, { x: nd.tx, y: nd.ty }]));
  const phantomCountBySource = new Map<string, number>();
  for (const phantom of graph.phantoms) {
    const source = phantom.from.find((s) => placedAt.has(s));
    if (!source) continue;
    const at = placedAt.get(source)!;
    const baseAngle = Math.atan2(at.y, at.x);
    const idx = phantomCountBySource.get(source) ?? 0;
    phantomCountBySource.set(source, idx + 1);
    const step = Math.ceil(idx / 2) * 0.26;
    const angle = baseAngle + (idx === 0 ? 0 : idx % 2 === 1 ? step : -step);
    const radius = Math.hypot(at.x, at.y) + 55 + (idx % 2) * 14;
    nodes.push({
      id: `phantom:${phantom.title}`,
      noteId: null,
      title: phantom.title,
      tier: "phantom",
      isTask: false,
      status: null,
      r: 2,
      opacity: 0.5,
      tx: Math.cos(angle) * radius,
      ty: Math.sin(angle) * radius,
    });
  }
  const orphanRing = rel.order(orphans.map((o) => o.id).sort((a, b) => a.localeCompare(b)));
  const orphanShells: string[][] = [];
  for (let i = 0; i < orphanRing.length; ) {
    const r = RO + orphanShells.length * ORPHAN_GAP;
    const cap = Math.max(8, Math.floor((Math.PI * 2 * r) / 64));
    orphanShells.push(orphanRing.slice(i, i + cap));
    i += cap;
  }
  orphanShells.forEach((shell, s) => {
    const r = RO + s * ORPHAN_GAP;
    shell.forEach((id, i) => {
      const angle = -Math.PI / 2 + s * 0.37 + (i * Math.PI * 2) / shell.length;
      const note = noteById.get(id)!;
      nodes.push({
        id,
        noteId: id,
        title: label(note.title),
        tier: "orphan",
        isTask: note.kind === "task",
        status: note.task_status,
        r: Math.min(3, (note.kind === "task" ? 2 : 1) + Math.floor((wikiDeg.get(note.id) ?? 0) / 8)),
        opacity: 1,
        tx: Math.cos(angle) * r,
        ty: Math.sin(angle) * r,
      });
    });
  });
  const nodeIds = new Set(nodes.map((node) => node.id));
  const wiredPairs = new Set<string>();
  const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  for (const edge of graphEdges) {
    if (!nodeIds.has(edge.from) || !nodeIds.has(edge.to)) continue;
    wiredPairs.add(pairKey(edge.from, edge.to));
    if (edge.kind === "project") {
      edges.push({
        a: edge.from,
        b: edge.to,
        type: "project",
        why: `project "${titleOf.get(edge.from)}". ${titleOf.get(edge.to)} lives in it`,
      });
    } else if (edge.kind === "goal") {
      edges.push({
        a: edge.from,
        b: edge.to,
        type: "goal",
        why: `Toward “${titleOf.get(edge.to)}”. ${titleOf.get(edge.from)} serves this Goal`,
      });
    } else if (edge.kind === "related") {
      const tied = tieFolder.get(tieKey(edge.from, edge.to));
      edges.push({
        a: edge.from,
        b: edge.to,
        type: "related",
        why: `same project "${tied ?? ""}" · nearest by text`,
      });
    } else {
      edges.push({
        a: edge.from,
        b: edge.to,
        type: "wiki",
        why: `[[${titleOf.get(edge.to)}]]. ${titleOf.get(edge.from)} → ${titleOf.get(edge.to)}`,
      });
    }
  }
  for (const phantom of graph.phantoms) {
    const id = `phantom:${phantom.title}`;
    if (!nodeIds.has(id)) continue;
    for (const source of phantom.from) {
      if (!nodeIds.has(source)) continue;
      edges.push({
        a: source,
        b: id,
        type: "wiki",
        why: `[[${phantom.title}]]. Not created yet · click the node to create it`,
      });
    }
  }
  const relatedCap = Math.min(40, Math.max(14, Math.round(notes.length / 6)));
  const relatedFloor = 0.22;
  const RELATED_DEGREE_CAP = 3;
  const relDegree = new Map<string, number>();
  let relTaken = 0;
  for (const pair of rel.topPairs(relatedFloor, relatedCap * 3)) {
    if (relTaken >= relatedCap) break;
    if (isProjectId(pair.a) || isProjectId(pair.b)) continue;
    const ha = hubOf.get(pair.a);
    if (ha !== undefined && ha === hubOf.get(pair.b)) continue;
    if (wiredPairs.has(pairKey(pair.a, pair.b))) continue;
    if (!nodeIds.has(pair.a) || !nodeIds.has(pair.b)) continue;
    if ((relDegree.get(pair.a) ?? 0) >= RELATED_DEGREE_CAP) continue;
    if ((relDegree.get(pair.b) ?? 0) >= RELATED_DEGREE_CAP) continue;
    relDegree.set(pair.a, (relDegree.get(pair.a) ?? 0) + 1);
    relDegree.set(pair.b, (relDegree.get(pair.b) ?? 0) + 1);
    relTaken++;
    const names = `${titleOf.get(pair.a)} ↔ ${titleOf.get(pair.b)}`;
    const words = rel.explain?.(pair.a, pair.b, 3) ?? [];
    const why =
      words.length > 0
        ? `related by text · shares ${words.map((w) => `“${w}”`).join(", ")}. ${names}`
        : `related by text · ${Math.round(pair.score * 100)}%. ${names}`;
    edges.push({ a: pair.a, b: pair.b, type: "related", why });
  }
  if (projectMembers.size > 0) {
    for (const node of nodes) {
      if (!isProjectId(node.id)) continue;
      node.isFolder = true;
      node.noteId = null;
      node.memberCount = projectMembers.get(node.id.slice(7))?.length ?? 0;
    }
  }
  let pinnedCount = 0;
  for (const node of nodes) {
    const pin = node.noteId ? pins.get(node.noteId) : undefined;
    if (pin) {
      node.tx = pin.x;
      node.ty = pin.y;
      node.pinned = true;
      pinnedCount++;
    }
  }
  {
    const parts = nodes.map((nd) => ({
      nd,
      movable: (nd.tier === "fan" || nd.tier === "phantom") && !nd.pinned,
    }));
    const cell = MIN_APART;
    for (let pass = 0; pass < 10; pass++) {
      let moved = false;
      const grid = new Map<string, number[]>();
      parts.forEach((p, idx) => {
        const key = `${Math.floor(p.nd.tx / cell)}|${Math.floor(p.nd.ty / cell)}`;
        const bucket = grid.get(key);
        if (bucket) bucket.push(idx);
        else grid.set(key, [idx]);
      });
      for (const [key, bucket] of grid) {
        const [cx = 0, cy = 0] = key.split("|").map(Number);
        const near: number[] = [];
        for (let dx = -1; dx <= 1; dx++) {
          for (let dy = -1; dy <= 1; dy++) {
            const other = grid.get(`${cx + dx}|${cy + dy}`);
            if (other) near.push(...other);
          }
        }
        for (const i of bucket) {
          for (const j of near) {
            if (j <= i) continue;
            const a = parts[i]!;
            const b = parts[j]!;
            if (!a.movable && !b.movable) continue;
            const ddx = b.nd.tx - a.nd.tx;
            const ddy = b.nd.ty - a.nd.ty;
            const d = Math.hypot(ddx, ddy);
            if (d >= MIN_APART || d === 0) continue;
            const push = (MIN_APART - d) / 2;
            const ux = d > 0 ? ddx / d : 1;
            const uy = d > 0 ? ddy / d : 0;
            if (a.movable && b.movable) {
              a.nd.tx -= ux * push;
              a.nd.ty -= uy * push;
              b.nd.tx += ux * push;
              b.nd.ty += uy * push;
            } else if (a.movable) {
              a.nd.tx -= ux * push * 2;
              a.nd.ty -= uy * push * 2;
            } else {
              b.nd.tx += ux * push * 2;
              b.nd.ty += uy * push * 2;
            }
            moved = true;
          }
        }
      }
      if (!moved) break;
    }
  }
  let reach = 0;
  for (const node of nodes) {
    reach = Math.max(reach, Math.hypot(node.tx, node.ty));
  }
  const ringExtent =
    (orphanRing.length > 0 ? RO + (orphanShells.length - 1) * ORPHAN_GAP : maxHubR * 1.3) + 190;
  return {
    nodes,
    edges,
    extent: Math.max(ringExtent, reach + 160),
    linkedCount: linked.filter((n) => !isProjectId(n.id)).length + moons.length,
    pinnedCount,
    goalCount: moons.length,
  };
}
