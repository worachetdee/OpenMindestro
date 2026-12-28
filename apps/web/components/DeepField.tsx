"use client";
import { consumeMapTap } from "@/lib/map-touch";
import { snippet } from "@/lib/text";
import { useEffect, useRef, useState, type MutableRefObject } from "react";
import { getGraph, setGoal } from "@/lib/corpus";
import { EV } from "@/lib/events";
import { projectRoot, scopeGraph, type FocusScope } from "@/lib/focus";
import { AVATAR_FORMS, readAvatarForm } from "@/components/AvatarNode";
import { useTaskColumn } from "@/lib/useTaskBoard";
import { NodePanelCard } from "@/components/NodePanelCard";
import { Button } from "@/components/ui/Button";
import { PHYS, bobX, bobY, drawLabel, drawMark, drawNode, nodeColor } from "@/lib/mapdraw";
import { readMapPalette } from "@/lib/theme";
import { hashPhase } from "@/lib/pixel";
import { useCorpus } from "@/lib/store";
import { useT } from "@/lib/i18n";
import { MENU } from "@/lib/ui";
import { MIND } from "@/locales/mind";
import { NODE_HINGE_LENGTH, pointNodePanel } from "@/lib/nodehinge";
import { filterMindGraph, type MindFilter, type MindSort } from "@/lib/mindview";
import { cloudCluster, cloudHash as hash32, cloudPrng as prng, seatCloud } from "@/lib/deepfieldlayout";
import { clearCard, headerFoot, visibleFrame, type MindInset } from "@/lib/mindframe";
const CFG = {
  coreR: 34,
  bodyR: 116,
  dustPerWord: 1 / 12,
  dustMin: 8,
  dustMax: 200,
  dustSigma: 7,
  linkStep: 2.4,
  labelMax: 8,
  focal: 420,
  frame: 5.0,
};
const LABEL_MAX = 28;
export interface DeepFieldApi {
  zoom: (factor: number) => void;
  reset: () => void;
  select: (id: string) => boolean;
}
interface Pt {
  x: number;
  y: number;
  z: number;
  motionKey?: string;
  tx?: number;
  ty?: number;
  tz?: number;
  r: number;
  a: number;
  phase: number;
  kind: 0 | 1 | 2;
  noteId: string | null;
  title: string;
  named: boolean;
  halo: boolean;
  isTask: boolean;
  status: "open" | "done" | null;
  isGoal: boolean;
  relation?: FieldRelation;
  linkAId?: string | null;
  linkBId?: string;
}
const pointId = (point: Pt) => point.noteId;
type FieldRelation = "wiki" | "goal-open" | "goal-done" | "spoke";
interface FieldLink {
  a: {
    x: number;
    y: number;
    z: number;
  };
  b: {
    x: number;
    y: number;
    z: number;
  };
  aId: string | null;
  bId: string;
  sag: number;
  core?: boolean;
  relation: FieldRelation;
}
function convexHull(
  pts: {
    x: number;
    y: number;
  }[],
): {
  x: number;
  y: number;
}[] {
  const p = [...pts].sort((a, b) => a.x - b.x || a.y - b.y);
  if (p.length <= 2) return p;
  const cross = (
    o: {
      x: number;
      y: number;
    },
    a: {
      x: number;
      y: number;
    },
    b: {
      x: number;
      y: number;
    },
  ) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower: typeof p = [];
  for (const q of p) {
    while (lower.length >= 2 && cross(lower[lower.length - 2]!, lower[lower.length - 1]!, q) <= 0)
      lower.pop();
    lower.push(q);
  }
  const upper: typeof p = [];
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i]!;
    while (upper.length >= 2 && cross(upper[upper.length - 2]!, upper[upper.length - 1]!, q) <= 0)
      upper.pop();
    upper.push(q);
  }
  lower.pop();
  upper.pop();
  return [...lower, ...upper];
}
function pointInPolygon(
  point: {
    x: number;
    y: number;
  },
  polygon: {
    x: number;
    y: number;
  }[],
) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]!;
    const b = polygon[j]!;
    const crosses =
      a.y > point.y !== b.y > point.y && point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x;
    if (crosses) inside = !inside;
  }
  return inside;
}
const isDark = (hex: string) => {
  const m = /^#?([0-9a-f]{6})/i.exec(hex.trim());
  if (!m) return false;
  const v = parseInt(m[1]!, 16);
  const lum = 0.2126 * ((v >> 16) & 255) + 0.7152 * ((v >> 8) & 255) + 0.0722 * (v & 255);
  return lum < 128;
};
export function DeepField({
  closing,
  animateEntry = true,
  spin,
  plate,
  outlines,
  lineConnectors,
  spotlightMatches,
  scope,
  travelRevision,
  filter,
  sort,
  onClose,
  onOpen,
  onPreview,
  drawerEditing = false,
  drawerNoteId = null,
  drawerCovers = false,
  editorNoteId,
  followActive = false,
  api,
  inset = { left: 0, top: 0 },
}: {
  closing: boolean;
  animateEntry?: boolean;
  spin: boolean;
  plate: boolean;
  outlines: boolean;
  lineConnectors: boolean;
  spotlightMatches: ReadonlySet<string> | null;
  scope: FocusScope | null;
  travelRevision?: number;
  filter: MindFilter;
  sort: MindSort;
  onClose: () => void;
  onOpen?: () => void;
  onPreview?: (id: string) => void;
  drawerEditing?: boolean;
  drawerNoteId?: string | null;
  drawerCovers?: boolean;
  editorNoteId?: string | null;
  followActive?: boolean;
  compact?: boolean;
  api: MutableRefObject<DeepFieldApi | null>;
  inset?: MindInset;
}) {
  const tm = useT(MIND);
  const { ready, open, notes, refresh, version, activeId, reportReadError } = useCorpus();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const insetRef = useRef(inset);
  useEffect(() => {
    insetRef.current = inset;
  }, [inset]);
  const pointsRef = useRef<Pt[]>([]);
  const linksRef = useRef<FieldLink[]>([]);
  const regionsRef = useRef<
    {
      name: string;
      noteIds: string[];
    }[]
  >([]);
  const noteProjRef = useRef<Map<string, string>>(new Map());
  const [selected, setSelected] = useState<{
    id: string;
    title: string;
    isTask: boolean;
    status: "open" | "done" | null;
    isGoal: boolean;
  } | null>(null);
  const [panelMsg, setPanelMsg] = useState<string | null>(null);
  const selectionColumn = useTaskColumn(selected?.id);
  const selectedRef = useRef<string | null>(null);
  useEffect(() => {
    selectedRef.current = selected?.id ?? null;
    setPanelMsg(null);
  }, [selected]);
  const openRef = useRef(open);
  openRef.current = open;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const onOpenRef = useRef(onOpen);
  onOpenRef.current = onOpen;
  const onPreviewRef = useRef(onPreview);
  onPreviewRef.current = onPreview;
  const spinRef = useRef(spin);
  spinRef.current = spin;
  const plateRef = useRef(plate);
  plateRef.current = plate;
  const outlinesRef = useRef(outlines);
  outlinesRef.current = outlines;
  const lineConnectorsRef = useRef(lineConnectors);
  lineConnectorsRef.current = lineConnectors;
  const filterRef = useRef(filter);
  filterRef.current = filter;
  const sortRef = useRef(sort);
  sortRef.current = sort;
  const spotlightHitsRef = useRef<Set<string> | null>(null);
  useEffect(() => {
    spotlightHitsRef.current = spotlightMatches ? new Set(spotlightMatches) : null;
  }, [spotlightMatches]);
  const notesRefLocal = useRef(notes);
  notesRefLocal.current = notes;
  const [built, setBuilt] = useState(0);
  const followedRef = useRef<string | null>(null);
  const scopeKey = scope ? (scope.kind === "loose" ? "loose" : `project:${scope.folder}`) : "expanded";
  const travelKey = `${scopeKey}|filter:${filter}`;
  const fadeInRef = useRef(0);
  const homeRef = useRef(false);
  const builtScopeRef = useRef<string | null>(null);
  const builtTravelRevisionRef = useRef<number | null>(null);
  useEffect(() => {
    if (!ready) return;
    let dead = false;
    const build = (travel: boolean) =>
      getGraph().then(
        (wholeGraph) => {
          if (dead) return;
          const scopedGraph = scope ? scopeGraph(wholeGraph, scope) : wholeGraph;
          const graph = filterMindGraph(scopedGraph, filter);
          if (travel) {
            fadeInRef.current = performance.now();
            if (stageRef.current) {
              stageRef.current.dataset.deepfieldRenderPhase = "travel";
            }
            homeRef.current = true;
            followedRef.current = null;
            setSelected(null);
          } else if (selectedRef.current && !graph.notes.some((n) => n.id === selectedRef.current)) {
            setSelected(null);
          }
          const phone = window.innerWidth < 768;
          const pts: Pt[] = [];
          const links: FieldLink[] = [];
          const graphNoteById = new Map(graph.notes.map((note) => [note.id, note]));
          const degree = new Map<string, number>();
          for (const e of graph.edges) {
            degree.set(e.from, (degree.get(e.from) ?? 0) + 1);
            degree.set(e.to, (degree.get(e.to) ?? 0) + 1);
          }
          const maxDeg = Math.max(1, ...degree.values());
          const named = new Set(
            graph.notes
              .filter((n) => n.title)
              .sort((a, b) => (degree.get(b.id) ?? 0) - (degree.get(a.id) ?? 0))
              .slice(0, CFG.labelMax)
              .map((n) => n.id),
          );
          const clusterOf = cloudCluster;
          const seatOf = seatCloud(graph, sort);
          {
            const byProj = new Map<string, string[]>();
            const noteProj = new Map<string, string>();
            for (const note of graph.notes) {
              if (!note.folder) continue;
              const root = projectRoot(note.folder);
              noteProj.set(note.id, root);
              if (!seatOf.has(note.id)) continue;
              const list = byProj.get(root) ?? [];
              list.push(note.id);
              byProj.set(root, list);
            }
            regionsRef.current = [...byProj.entries()]
              .filter(([, list]) => list.length >= 1)
              .map(([name, noteIds]) => ({ name, noteIds }));
            noteProjRef.current = noteProj;
          }
          for (const note of graph.notes) {
            const nr = prng(hash32(note.id) ^ 0x9e3779b9);
            const deg = (degree.get(note.id) ?? 0) / maxDeg;
            const seat = seatOf.get(note.id)!;
            pts.push({
              ...seat,
              motionKey: `note:${note.id}`,
              r: 2 + Math.round(deg * 2),
              a: 0.85 + deg * 0.15,
              phase: hashPhase(note.id),
              kind: 0,
              noteId: note.id,
              title: note.title || "…",
              named: named.has(note.id),
              halo: deg > 0.35,
              isTask: note.kind === "task",
              status: note.kind === "task" ? (note.task_status === "done" ? "done" : "open") : null,
              isGoal: note.is_goal === 1,
            });
            const gauss = () => Math.sqrt(-2 * Math.log(1 - nr())) * Math.cos(2 * Math.PI * nr());
            const grains = Math.min(
              CFG.dustMax,
              Math.max(CFG.dustMin, Math.round(note.word_count * CFG.dustPerWord)),
            );
            const n = phone ? Math.ceil(grains / 2) : grains;
            const sigma = CFG.dustSigma + deg * 4;
            for (let i = 0; i < n; i++) {
              pts.push({
                x: seat.x + gauss() * sigma,
                y: seat.y + gauss() * sigma * 0.8,
                z: seat.z + gauss() * sigma,
                motionKey: `dust:${note.id}:${i}`,
                r: 0.55 + nr() * 0.35,
                a: 0.4 + nr() * 0.2,
                phase: nr() * Math.PI * 2,
                kind: 1,
                noteId: note.id,
                title: "",
                named: false,
                halo: false,
                isTask: false,
                status: null,
                isGoal: false,
              });
            }
          }
          const addLink = (
            a: {
              x: number;
              y: number;
              z: number;
            },
            b: {
              x: number;
              y: number;
              z: number;
            },
            seed: number,
            aId: string | null,
            bId: string,
            core = false,
            relation: FieldRelation = core ? "spoke" : "wiki",
          ) => {
            const er = prng(seed >>> 0);
            const dist = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
            const steps = Math.max(3, Math.round(dist / CFG.linkStep));
            const sag = (er() - 0.5) * dist * 0.25;
            links.push({
              a: { ...a },
              b: { ...b },
              aId,
              bId,
              sag,
              core,
              relation,
            });
            for (let i = 1; i < steps; i++) {
              const t = i / steps;
              const arc = Math.sin(t * Math.PI);
              pts.push({
                x: a.x + (b.x - a.x) * t + (er() - 0.5) * 0.8,
                y: a.y + (b.y - a.y) * t + sag * arc + (er() - 0.5) * 0.8,
                z: a.z + (b.z - a.z) * t + (er() - 0.5) * 0.8,
                motionKey: `link:${aId ?? "core"}:${bId}:${i}`,
                r: 0.6,
                a: 0.5,
                phase: er() * Math.PI * 2,
                kind: 2,
                noteId: null,
                title: "",
                named: false,
                halo: false,
                isTask: false,
                status: null,
                isGoal: false,
                relation,
                linkAId: aId,
                linkBId: bId,
              });
            }
          };
          for (const e of graph.edges) {
            const a = seatOf.get(e.from);
            const b = seatOf.get(e.to);
            if (!a || !b) continue;
            const task = graphNoteById.get(e.from);
            const relation: FieldRelation =
              e.kind === "goal" ? (task?.task_status === "done" ? "goal-done" : "goal-open") : "wiki";
            addLink(a, b, hash32(e.from) ^ hash32(e.to), e.from, e.to, false, relation);
          }
          const coreTargets = new Map<string, (typeof graph.notes)[number]>();
          for (const note of graph.notes) {
            const cluster = clusterOf(note);
            const standing = coreTargets.get(cluster);
            const noteDegree = degree.get(note.id) ?? 0;
            const standingDegree = standing ? (degree.get(standing.id) ?? 0) : -1;
            if (
              !standing ||
              noteDegree > standingDegree ||
              (noteDegree === standingDegree && note.id < standing.id)
            ) {
              coreTargets.set(cluster, note);
            }
          }
          for (const [cluster, note] of coreTargets) {
            const target = seatOf.get(note.id);
            if (!target) continue;
            addLink(
              { x: 0, y: 0, z: 0 },
              target,
              hash32(`core:${cluster}:${note.id}`),
              null,
              note.id,
              true,
            );
          }
          const previousByKey = travel
            ? null
            : new Map(
                pointsRef.current.flatMap((point) =>
                  point.motionKey ? [[point.motionKey, point] as const] : [],
                ),
              );
          pts.forEach((point) => {
            point.tx = point.x;
            point.ty = point.y;
            point.tz = point.z;
            const standing = point.motionKey ? previousByKey?.get(point.motionKey) : undefined;
            if (!standing || standing.kind !== point.kind || standing.noteId !== point.noteId) return;
            point.x = standing.x;
            point.y = standing.y;
            point.z = standing.z;
          });
          pointsRef.current = pts;
          linksRef.current = links;
          setBuilt((value) => value + 1);
        },
        (error) => {
          if (!dead) reportReadError(error);
        },
      );
    const previousTravelKey = builtScopeRef.current;
    const previousTravelRevision = builtTravelRevisionRef.current;
    const travel =
      travelRevision === undefined
        ? previousTravelKey !== null && previousTravelKey !== travelKey
        : previousTravelRevision !== null && previousTravelRevision !== travelRevision;
    builtScopeRef.current = travelKey;
    builtTravelRevisionRef.current = travelRevision ?? null;
    void build(travel);
    let refresh: ReturnType<typeof setTimeout> | null = null;
    const onData = () => {
      if (refresh) clearTimeout(refresh);
      refresh = setTimeout(() => {
        refresh = null;
        void build(false);
      }, 400);
    };
    window.addEventListener(EV.dbChanged, onData);
    return () => {
      dead = true;
      if (refresh) clearTimeout(refresh);
      window.removeEventListener(EV.dbChanged, onData);
    };
  }, [ready, reportReadError, scopeKey, filter, sort, version]);
  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    stage.dataset.deepfieldRenderPhase = "settled";
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let pal = readMapPalette();
    const themeWatch = new MutationObserver(() => {
      pal = readMapPalette();
    });
    themeWatch.observe(document.documentElement, { attributes: true });
    const halo = document.createElement("canvas");
    halo.width = 64;
    halo.height = 64;
    {
      const hctx = halo.getContext("2d")!;
      const g = hctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, "rgba(255,255,255,0.10)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      hctx.fillStyle = g;
      hctx.fillRect(0, 0, 64, 64);
    }
    let theta = 0.6;
    let tilt = -0.18;
    let thetaTo = theta;
    let tiltTo = tilt;
    let dolly = 1;
    let dollyTo = 1;
    const center = { x: 0, y: 0, z: 0 };
    let dimT = 0;
    let dragging = false;
    let moved = 0;
    let lx = 0;
    let ly = 0;
    let lastGround = "";
    let running = true;
    let raf = 0;

    let lastT = performance.now();
    const mouse = { sx: 0, sy: 0, inside: false };
    let hoverId: string | null = null;
    let hoverRegion: string | null = null;

    const seats = new Map<
      string,
      {
        sx: number;
        sy: number;
        hr: number;
      }
    >();
    const coreForm = readAvatarForm();
    const corePhase = hashPhase("center");
    const selectNote = (id: string) => {
      const p = pointsRef.current.find((point) => point.kind === 0 && pointId(point) === id);
      if (!p) return false;
      const row = notesRefLocal.current.find((note) => note.id === id);
      selectedRef.current = id;
      setSelected({
        id,
        title: p.title || row?.title || "…",
        isTask: row?.kind === "task",
        status: row?.kind === "task" ? (row.task_status === "done" ? "done" : "open") : null,
        isGoal: row?.is_goal === 1,
      });
      return true;
    };
    api.current = {
      zoom: (factor: number) => {
        dollyTo = Math.max(0.3, Math.min(2.6, dollyTo * factor));
      },
      reset: () => {
        thetaTo = 0.6;
        tiltTo = -0.18;
        dollyTo = 1;
      },
      select: selectNote,
    };
    const pointers = new Map<
      number,
      {
        x: number;
        y: number;
      }
    >();
    let pinchDist = 0;
    const onDown = (e: PointerEvent) => {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      canvas.setPointerCapture(e.pointerId);
      if (pointers.size === 2) {
        const [a2, b2] = [...pointers.values()];
        pinchDist = Math.hypot(a2!.x - b2!.x, a2!.y - b2!.y);
        dragging = false;
        moved = 99;
        return;
      }
      dragging = true;
      moved = 0;
      lx = e.clientX;
      ly = e.clientY;
    };
    const onMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (e.pointerType === "mouse") {
        mouse.sx = e.clientX - rect.left;
        mouse.sy = e.clientY - rect.top;
        mouse.inside = true;
      }
      if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size >= 2) {
        const [a2, b2] = [...pointers.values()];
        const dist = Math.hypot(a2!.x - b2!.x, a2!.y - b2!.y);
        if (pinchDist > 0 && dist > 0)
          dollyTo = Math.max(0.3, Math.min(2.6, dollyTo * (dist / pinchDist)));
        pinchDist = dist;
        return;
      }
      if (!dragging) return;
      moved += Math.abs(e.clientX - lx) + Math.abs(e.clientY - ly);
      theta += (e.clientX - lx) * 0.005;
      tilt = Math.max(-1.2, Math.min(1.2, tilt + (e.clientY - ly) * 0.004));
      thetaTo = theta;
      tiltTo = tilt;
      lx = e.clientX;
      ly = e.clientY;
    };
    const onUp = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinchDist = 0;
      if (pointers.size === 1) {
        const [p1] = [...pointers.values()];
        dragging = true;
        moved = 99;
        lx = p1!.x;
        ly = p1!.y;
        return;
      }
      const wasTap = dragging && moved <= 4;
      dragging = false;
      if (!wasTap) return;
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      let best: string | null = null;
      let bestD = Infinity;
      for (const [id, st] of seats) {
        const d = Math.hypot(st.sx - sx, st.sy - sy);
        if (d < st.hr && d < bestD) {
          bestD = d;
          best = id;
        }
      }
      if (best) {
        selectNote(best);
      } else {
        setSelected(null);
      }
    };
    const onCancel = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      if (pointers.size === 0) {
        dragging = false;
        pinchDist = 0;
      }
    };
    const onLeave = () => {
      mouse.inside = false;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      dollyTo = Math.max(0.3, Math.min(2.6, dollyTo * (e.deltaY < 0 ? 1.08 : 1 / 1.08)));
    };
    canvas.addEventListener("touchend", consumeMapTap, { passive: false });
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onCancel);
    canvas.addEventListener("pointerleave", onLeave);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    let dpr = 0;
    let cw = 0;
    let ch = 0;
    let needSize = false;
    const size = () => {
      const r = stage.getBoundingClientRect();
      cw = r.width;
      ch = r.height;
      canvas.width = Math.round(cw * dpr);
      canvas.height = Math.round(ch * dpr);
      canvas.style.width = `${cw}px`;
      canvas.style.height = `${ch}px`;
    };
    const frame = (now: number) => {
      if (!running) return;
      raf = requestAnimationFrame(frame);
      const live = window.devicePixelRatio || 1;
      if (live !== dpr) {
        dpr = live;
        size();
      } else if (needSize) {
        size();
      }
      needSize = false;
      const t = now / 1000;
      const dt = Math.min(0.1, (now - lastT) / 1000);
      lastT = now;
      const onPlate = plateRef.current;
      const pal2 = pal;
      const connectorColor = (relation: FieldRelation | undefined) =>
        onPlate
          ? pal2.ink2
          : relation === "goal-open"
            ? pal2.task
            : relation === "goal-done"
              ? pal2.done
              : relation === "spoke"
                ? pal2.link
                : pal2.ink2;
      const fadeIn = still ? 1 : Math.min(1, (now - fadeInRef.current) / 350);
      if (fadeIn >= 1 && stage.dataset.deepfieldRenderPhase === "travel") {
        stage.dataset.deepfieldRenderPhase = "settled";
      }
      if (homeRef.current) {
        homeRef.current = false;
        dollyTo = 1;
      }
      if (spinRef.current && !still && !dragging) {
        theta += 0.012 * dt;
        thetaTo = theta;
      }
      const camEase = still ? 1 : 0.16;
      dolly += (dollyTo - dolly) * camEase;
      if (!dragging) {
        theta += (thetaTo - theta) * camEase;
        tilt += (tiltTo - tilt) * camEase;
      }
      if (pal2.ground !== lastGround) {
        stage.style.backgroundColor = pal2.ground;
        lastGround = pal2.ground;
      }
      const dark = isDark(pal2.ground);
      const sortEase = still ? 1 : 1 - Math.pow(0.001, dt / 0.65);

      for (const point of pointsRef.current) {
        const tx = point.tx ?? point.x;
        const ty = point.ty ?? point.y;
        const tz = point.tz ?? point.z;
        if (
          Math.abs(tx - point.x) > 0.01 ||
          Math.abs(ty - point.y) > 0.01 ||
          Math.abs(tz - point.z) > 0.01
        ) {
          point.x += (tx - point.x) * sortEase;
          point.y += (ty - point.y) * sortEase;
          point.z += (tz - point.z) * sortEase;
        } else {
          point.x = tx;
          point.y = ty;
          point.z = tz;
        }
      }
      const selId = selectedRef.current;
      const selPt = selId ? pointsRef.current.find((p) => pointId(p) === selId) : null;
      const ease = still ? 1 : 0.12;
      center.x += ((selPt?.x ?? 0) - center.x) * ease;
      center.y += ((selPt?.y ?? 0) - center.y) * ease;
      center.z += ((selPt?.z ?? 0) - center.z) * ease;
      dimT += ((selPt ? 1 : 0) - dimT) * (still ? 1 : 0.15);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 1;
      ctx.fillStyle = pal2.ground;
      ctx.fillRect(0, 0, cw, ch);
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);
      const sinX = Math.sin(tilt);
      const cosX = Math.cos(tilt);
      const { cx, cy } = visibleFrame(cw, ch, insetRef.current);
      const basis = insetRef.current.fit
        ? Math.min(insetRef.current.fit.w, insetRef.current.fit.h)
        : Math.min(cw, ch);
      const fit = (basis / (CFG.bodyR * CFG.frame)) * CFG.focal * 0.01;
      const seat = (p: Pt) => {
        const px = p.x - center.x;
        const py = p.y - center.y;
        const pz = p.z - center.z;
        const x1 = px * cosT + pz * sinT;
        const z1 = -px * sinT + pz * cosT;
        const y1 = py * cosX - z1 * sinX;
        const z2 = py * sinX + z1 * cosX;
        const k = (CFG.focal / (CFG.focal + z2 * dolly)) * dolly;
        const amp = still ? 0 : p.kind === 0 ? 1.6 : 0.9;
        return {
          sx: cx + x1 * k * fit + (amp ? bobX(t, p.phase, amp) : 0),
          sy: cy + y1 * k * fit + (amp ? bobY(t, p.phase, amp) : 0),
          k,
          behind: z2 * dolly < -CFG.focal * 0.9,
        };
      };
      const quiet = 1 - dimT * 0.72;
      const spotHits = spotlightHitsRef.current;
      const spotQuiet = spotHits ? 0.2 : 1;
      const selectedFocus = new Set<string>();
      if (selId && !spotHits) {
        selectedFocus.add(selId);
        for (const link of linksRef.current) {
          if (link.aId === selId) selectedFocus.add(link.bId);
          if (link.bId === selId && link.aId) selectedFocus.add(link.aId);
        }
      }
      const noteFocusAlpha = (noteId: string | null) =>
        !selId || spotHits || (noteId !== null && selectedFocus.has(noteId)) ? 1 : quiet;
      const linkFocusAlpha = (aId: string | null | undefined, bId?: string) =>
        !selId || spotHits || aId === selId || bId === selId ? 1 : quiet;
      seats.clear();
      let nextHover: string | null = null;
      let hoverD = Infinity;
      const closeUp = dolly > 1.3;
      const notePoints = new Map<string, Pt>();
      for (const p of pointsRef.current) {
        if (p.kind !== 0 || !pointId(p)) continue;
        notePoints.set(pointId(p)!, p);
        const st = seat(p);
        if (st.behind) continue;
        const hr = Math.max(12, p.r * Math.max(1, 2.2 * st.k) + 8);
        seats.set(pointId(p)!, { sx: st.sx, sy: st.sy, hr });
        if (mouse.inside) {
          const d = Math.hypot(st.sx - mouse.sx, st.sy - mouse.sy);
          if (d < hr && d < hoverD) {
            hoverD = d;
            nextHover = pointId(p);
          }
        }
      }
      hoverId = nextHover;
      hoverRegion = null;

      canvas.style.cursor = hoverId ? "pointer" : "default";
      if (outlinesRef.current && regionsRef.current.length > 0) {
        const PAD = 14;
        const projected: {
          name: string;
          hull: {
            x: number;
            y: number;
          }[];
          depth: number;
        }[] = [];
        for (const reg of regionsRef.current) {
          const ring: {
            x: number;
            y: number;
          }[] = [];
          let depth = 0;
          let depthN = 0;
          let clipped = false;
          for (const noteId of reg.noteIds) {
            const s = notePoints.get(noteId);
            if (!s) continue;
            const st = seat({
              x: s.x,
              y: s.y,
              z: s.z,
              r: 0.6,
              a: 1,
              phase: 0,
              kind: 2,
              noteId: null,
              title: "",
              named: false,
              halo: false,
              isTask: false,
              status: null,
              isGoal: false,
            });
            if (st.k > 3) {
              clipped = true;
              break;
            }
            if (st.behind) continue;
            depth += st.k;
            depthN += 1;
            for (let i = 0; i < 8; i++) {
              const a3 = (i / 8) * Math.PI * 2;
              ring.push({
                x: st.sx + Math.cos(a3) * PAD,
                y: st.sy + Math.sin(a3) * PAD,
              });
            }
          }
          if (clipped || ring.length < 3) continue;
          const hull = convexHull(ring);
          if (hull.length < 3) continue;
          projected.push({
            name: reg.name,
            hull,
            depth: depthN > 0 ? depth / depthN : 0,
          });
        }
        projected.sort((a, b) => a.depth - b.depth);
        if (mouse.inside) {
          for (const reg of projected) {
            if (!pointInPolygon({ x: mouse.sx, y: mouse.sy }, reg.hull)) continue;
            hoverRegion = reg.name;
          }
        }
        const hoveredProj = hoverId ? (noteProjRef.current.get(hoverId) ?? null) : null;
        const selectedProj = selectedRef.current
          ? (noteProjRef.current.get(selectedRef.current) ?? null)
          : null;
        const activeProj = hoveredProj ?? hoverRegion ?? selectedProj;

        for (const reg of projected) {
          const { hull } = reg;
          const lit = reg.name === activeProj;
          ctx.strokeStyle = lit ? pal2.node : pal2.ink2;
          ctx.lineWidth = 1;
          ctx.globalAlpha = (lit ? 0.55 : 0.16) * fadeIn * quiet * spotQuiet;
          ctx.beginPath();
          const n = hull.length;
          const mx = (i: number) => (hull[i % n]!.x + hull[(i + 1) % n]!.x) / 2;
          const my = (i: number) => (hull[i % n]!.y + hull[(i + 1) % n]!.y) / 2;
          ctx.moveTo(mx(n - 1), my(n - 1));
          for (let i = 0; i < n; i++) {
            ctx.quadraticCurveTo(hull[i]!.x, hull[i]!.y, mx(i), my(i));
          }
          ctx.closePath();
          if (lit) {
            ctx.fillStyle = pal2.node;
            ctx.globalAlpha = 0.06 * fadeIn * spotQuiet;
            ctx.fill();
            ctx.globalAlpha = 0.55 * fadeIn * quiet * spotQuiet;
          }
          ctx.stroke();
          let topI = 0;
          for (let i = 1; i < n; i++) if (hull[i]!.y < hull[topI]!.y) topI = i;
          drawLabel(ctx, {
            x: hull[topI]!.x,
            y: hull[topI]!.y - 6,
            text: reg.name,
            size: 10,
            medium: true,
            color: lit ? pal2.ink : pal2.ink2,
            alpha: (lit ? 0.9 : 0.45) * fadeIn * quiet * spotQuiet,
            maxChars: LABEL_MAX,
          });
        }
        ctx.globalAlpha = 1;
      }
      if (dark) {
        ctx.globalCompositeOperation = "lighter";
        for (const p of pointsRef.current) {
          if (!p.halo) continue;
          const st = seat(p);
          if (st.behind) continue;
          const rr = p.r * st.k * 7;
          const spotLit = !spotHits || (p.noteId !== null && spotHits.has(p.noteId));
          ctx.globalAlpha = noteFocusAlpha(pointId(p)) * fadeIn * (spotLit ? 1 : spotQuiet);
          ctx.drawImage(halo, st.sx - rr, st.sy - rr, rr * 2, rr * 2);
        }
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = 1;
      }
      if (lineConnectorsRef.current) {
        for (const link of linksRef.current) {
          const goal = link.relation.startsWith("goal-");
          ctx.strokeStyle = connectorColor(link.relation);
          ctx.lineWidth = goal ? 1.15 : link.core ? 0.9 : 0.8;
          ctx.globalAlpha =
            (goal ? 0.55 : link.core ? 0.2 : 0.28) *
            linkFocusAlpha(link.aId, link.bId) *
            fadeIn *
            spotQuiet;
          const a = link.aId ? (notePoints.get(link.aId) ?? link.a) : link.a;
          const b = notePoints.get(link.bId) ?? link.b;
          ctx.beginPath();
          let drawing = false;
          for (let i = 0; i <= 16; i++) {
            const q = i / 16;
            const arc = Math.sin(q * Math.PI);
            const st = seat({
              x: a.x + (b.x - a.x) * q,
              y: a.y + (b.y - a.y) * q + link.sag * arc,
              z: a.z + (b.z - a.z) * q,
              phase: 0,
              kind: 2,
            } as Pt);
            if (st.behind) {
              drawing = false;
              continue;
            }
            if (drawing) ctx.lineTo(st.sx, st.sy);
            else ctx.moveTo(st.sx, st.sy);
            drawing = true;
          }
          ctx.stroke();
        }
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
      }
      for (const p of pointsRef.current) {
        if (p.kind === 0 || (p.kind === 2 && lineConnectorsRef.current)) continue;
        const st = seat(p);
        if (st.behind) continue;
        ctx.fillStyle = connectorColor(p.relation);
        const rr = Math.max(0.4, p.r * st.k);
        const spotLit = !spotHits || (p.noteId !== null && spotHits.has(p.noteId));
        const focusAlpha =
          p.kind === 2 ? linkFocusAlpha(p.linkAId, p.linkBId) : noteFocusAlpha(pointId(p));
        ctx.globalAlpha =
          Math.min(0.8, p.a * (0.35 + 0.65 * st.k)) * focusAlpha * fadeIn * (spotLit ? 1 : spotQuiet);
        ctx.fillRect(st.sx - rr, st.sy - rr, rr * 2, rr * 2);
      }
      ctx.globalAlpha = 1;
      const order: {
        p: Pt | null;
        st: ReturnType<typeof seat>;
      }[] = [];
      for (const p of pointsRef.current) {
        if (p.kind !== 0 || !pointId(p)) continue;
        const st = seat(p);
        if (st.behind) continue;
        order.push({ p, st });
      }
      const coreSt = seat({ x: 0, y: 0, z: 0, phase: corePhase, kind: 0 } as Pt);
      if (!coreSt.behind) order.push({ p: null, st: coreSt });
      order.sort((a, b) => a.st.k - b.st.k);
      for (const { p, st } of order) {
        if (p === null) {
          const cell = Math.max(1, 2.2 * st.k);
          const spec = AVATAR_FORMS[coreForm] ?? AVATAR_FORMS[0]!;
          if (onPlate) {
            ctx.fillStyle = pal2.node;
            ctx.globalAlpha = Math.min(1, 0.95 * fadeIn);
            ctx.beginPath();
            ctx.arc(st.sx, st.sy, 3.2 * st.k + 2, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;
          } else if (spec.mark) {
            drawMark(ctx, {
              x: st.sx,
              y: st.sy,
              cell,
              color: pal2.node,
              alpha: Math.min(1, 0.95 * fadeIn),
            });
          } else {
            drawNode(ctx, {
              x: st.sx,
              y: st.sy,
              r: spec.r ?? 4,
              cell,
              color: pal2.node,
              alpha: Math.min(1, 0.95 * fadeIn),
            });
          }
          const coreLabelY = st.sy + 8 * cell + 10;
          drawLabel(ctx, {
            x: st.sx,
            y: coreLabelY,
            text: "you",
            size: 12,
            medium: true,
            color: pal2.ink,
            alpha: fadeIn,
          });
          continue;
        }
        const isSel = pointId(p) === selId;
        const isHover = pointId(p) === hoverId;
        const cell = Math.max(1, 2.2 * st.k);
        const lit = spotHits
          ? isHover || (p.noteId !== null && spotHits.has(p.noteId))
            ? 1
            : spotQuiet
          : isHover || noteFocusAlpha(pointId(p)) === 1
            ? 1
            : quiet;
        const alpha = Math.min(1, p.a * (0.4 + 0.6 * st.k)) * lit * fadeIn;
        const r = p.r + (isHover && !isSel ? 1 : 0);
        if (onPlate) {
          ctx.fillStyle = pal2.node;
          ctx.globalAlpha = alpha;
          ctx.beginPath();
          ctx.arc(st.sx, st.sy, Math.max(1, r * st.k * 0.9), 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        } else {
          drawNode(ctx, {
            x: st.sx,
            y: st.sy,
            r,
            cell,
            color: nodeColor(pal, p.isTask, p.status, Math.sin(p.phase) > 0),
            alpha,
          });
        }
        if (!onPlate && p.isGoal) {
          ctx.fillStyle = nodeColor(pal, p.isTask, p.status);
          ctx.globalAlpha = 0.5 * lit;
          const mr = (r + 2.4) * cell;
          for (let i = 0; i < 10; i++) {
            const a3 = (i / 10) * Math.PI * 2 + t * 0.12;
            ctx.fillRect(
              Math.round(st.sx + Math.cos(a3) * mr - 1),
              Math.round(st.sy + Math.sin(a3) * mr - 1),
              2,
              2,
            );
          }
          ctx.globalAlpha = 1;
        }
        if (isSel) {
          const rr = (p.r + 3) * cell;
          ctx.fillStyle = pal2.ink;
          ctx.globalAlpha = 0.6 + Math.sin(t * PHYS.selectionBreath) * 0.25;
          for (let i = 0; i < 16; i++) {
            const a2 = (i / 16) * Math.PI * 2;
            ctx.fillRect(
              Math.round(st.sx + Math.cos(a2) * rr - 1),
              Math.round(st.sy + Math.sin(a2) * rr - 1),
              2,
              2,
            );
          }
          ctx.globalAlpha = 1;
        }
        if (!isSel && (p.named || isHover || closeUp || st.k > 1.35)) {
          drawLabel(ctx, {
            x: st.sx,
            y: st.sy + (p.r + 2.2) * cell + 10,
            text: p.title,
            size: p.named ? 12 : 10,
            medium: true,
            color: p.named || isHover ? pal2.ink : pal2.ink2,
            alpha: Math.min(1, alpha + 0.2),
            maxChars: LABEL_MAX,
          });
        }
      }
      const panel = panelRef.current;
      if (panel) {
        const st = selId ? seats.get(selId) : null;
        if (st) {
          const pw = panel.offsetWidth || 220;
          const ph = panel.offsetHeight || 80;
          let px2 = st.sx - pw / 2;
          px2 = Math.max(
            insetRef.current.left + 8,
            Math.min(px2, cw - (insetRef.current.right ?? 0) - pw - 8),
          );
          const gap = st.hr + NODE_HINGE_LENGTH;
          let py2 = st.sy + gap;
          const floor = ch - (insetRef.current.bottom ?? 0) - 8;
          if (py2 + ph > floor) py2 = st.sy - gap - ph;
          const top = Math.max(insetRef.current.top, headerFoot(panel));
          py2 = Math.max(top + 8, Math.min(py2, floor - ph));
          if (document.documentElement.dataset.duo) {
            const toolbar = panel
              .closest("[data-inspect-floor]")
              ?.querySelector<HTMLElement>("[data-space-floor]");
            const box = toolbar?.getBoundingClientRect();
            const origin = panel.offsetParent?.getBoundingClientRect();
            ({ px: px2, py: py2 } = clearCard(
              { px: px2, py: py2, pw, ph },
              { ax: st.sx, ay: st.sy, gap },
              { ...insetRef.current, top },
              cw,
              ch,
              box && origin && box.height ? box.top - origin.top : null,
            ));
          }
          const below = py2 >= st.sy;
          pointNodePanel(
            panel,
            below ? "top" : "bottom",
            st.sx - px2,
            (below ? st.sy + st.hr : st.sy - st.hr) - py2,
            pw,
            ph,
          );
          panel.style.transform = `translate(${Math.round(px2)}px, ${Math.round(py2)}px)`;
          panel.style.opacity = "1";
        } else {
          panel.style.opacity = "0";
        }
      }
    };
    raf = requestAnimationFrame(frame);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      e.preventDefault();
      if (selectedRef.current) setSelected(null);
      else onCloseRef.current();
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", size);
    const roomWatch = new ResizeObserver(() => {
      needSize = true;
    });
    roomWatch.observe(stage);
    return () => {
      running = false;
      cancelAnimationFrame(raf);
      themeWatch.disconnect();
      roomWatch.disconnect();
      api.current = null;
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", size);
      canvas.removeEventListener("touchend", consumeMapTap);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onCancel);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("wheel", onWheel);
    };
  }, [api]);
  useEffect(() => {
    if (!followActive) return;
    if (!activeId) {
      followedRef.current = null;
      return;
    }
    if (followedRef.current === activeId) return;
    if (!api.current?.select(activeId)) return;
    followedRef.current = activeId;
  }, [activeId, api, built, followActive]);
  const canOpenSelected = Boolean(
    selected &&
    (editorNoteId === undefined
      ? !onPreview || selected.id !== activeId
      : selected.id !== editorNoteId),
  );
  const openSelected = () => {
    if (!selected) return;
    if (onPreviewRef.current) {
      onPreviewRef.current(selected.id);
    } else {
      openRef.current(selected.id);
      onOpenRef.current?.();
    }
  };
  return (
    <div
      ref={stageRef}
      data-deepfield-stage
      data-deepfield-entry={animateEntry ? "transition" : "settled"}
      className={`${animateEntry ? "motion-fade" : ""} absolute inset-0 z-[3] bg-bg transition-opacity duration-200 motion-reduce:transition-none ${closing ? "opacity-0" : "opacity-100"}`}
    >
      <canvas ref={canvasRef} className="h-full w-full touch-none" />

      {selected && (!drawerEditing || (!drawerCovers && selected.id !== drawerNoteId)) && (
        <div
          ref={panelRef}
          data-deepfield-panel
          data-node-panel
          className="absolute left-0 top-0 w-60 text-xs"
          style={{ willChange: "transform", opacity: 0 }}
        >
          <NodePanelCard
            title={selected.title}
            isTask={selected.isTask}
            isGoal={selected.isGoal}
            noteId={selected.id}
            status={selected.status}
            meta={
              selected.isTask
                ? tm("taskStatus", {
                    status:
                      selected.status === "done"
                        ? tm("statusDone")
                        : (selectionColumn?.title ?? tm("statusOpen")),
                  })
                : tm("note")
            }
            summary={snippet(notes.find((n) => n.id === selected.id)?.content_md ?? "", 175)}
            viewTransitionName="mind-drawer-note"
            onTitleClick={canOpenSelected ? openSelected : undefined}
            titleActionLabel={canOpenSelected ? tm("openNote") : undefined}
          >
            <div className={MENU.panelSeparator} />
            <div className={MENU.group}>
              {canOpenSelected && (
                <Button
                  size="small"
                  variant="menuRow"
                  icon="file"
                  data-deepfield-open
                  onClick={openSelected}
                >
                  {tm("openNote")}
                </Button>
              )}
              <Button
                size="small"
                variant="menuRow"
                icon="goal"
                data-deepfield-goal
                onClick={() => {
                  const next = !selected.isGoal;
                  void setGoal(selected.id, next)
                    .then(() => {
                      setPanelMsg(null);
                      setSelected({ ...selected, isGoal: next });
                      void refresh();
                    })
                    .catch(() => setPanelMsg(tm("didntSave")));
                }}
              >
                {selected.isGoal ? tm("noLongerGoal") : tm("makeGoal")}
              </Button>
            </div>
            {panelMsg && (
              <>
                <div className={MENU.panelSeparator} />
                <p className="px-3 py-1.5 text-3xs text-ink-2">{panelMsg}</p>
              </>
            )}
          </NodePanelCard>
        </div>
      )}
    </div>
  );
}
