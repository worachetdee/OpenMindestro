"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { getNeighborhood, type GraphNode } from "@/lib/corpus";
import { useT } from "@/lib/i18n";
import { hashPhase } from "@/lib/pixel";
import { PHYS, bobX, bobY, drawEdge, drawLabel, drawNode, nodeColor } from "@/lib/mapdraw";
import { readMapPalette } from "@/lib/theme";
import { BTN, MENU } from "@/lib/ui";
import { useCorpus } from "@/lib/store";
import { MIND } from "@/locales/mind";
import { WorkIcon } from "@/components/WorkIcon";
const CELL_PX = 2.5;
const PHANTOM_DOTS = 10;
const PHANTOM_RING = 1.6;
const LABEL_MAX = 14;
interface PeekBody {
  key: string;
  node: GraphNode | null;
  title: string;
  isTask: boolean;
  status: "open" | "done" | null;
  phantom: boolean;
  r: number;
  tx: number;
  ty: number;
  x: number;
  y: number;
  sx: number;
  sy: number;
  spawned: boolean;
  phase: number;
  hoverT: number;
}
export function NodePeek({
  onExpand,
  visible = true,
  noteId: subjectId,
  card = true,
  onPick,
}: {
  onExpand?: () => void;
  visible?: boolean;
  noteId?: string;
  card?: boolean;
  onPick?: (node: { id: string | null; title: string }) => void;
} = {}) {
  const t = useT(MIND);
  const { notes, activeId, version, open, openByTitle } = useCorpus();
  const subject = subjectId ?? activeId;
  const note = useMemo(() => notes.find((row) => row.id === subject) ?? null, [notes, subject]);
  const [nodes, setNodes] = useState<GraphNode[]>([]);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bodiesRef = useRef<Map<string, PeekBody>>(new Map());
  const mouseRef = useRef({ sx: 0, sy: 0, inside: false });
  const noteRef = useRef(note);
  noteRef.current = note;
  const noteId = note?.id ?? null;
  const noteTitle = note?.title ?? null;
  const noteKind = note?.kind ?? null;
  const noteStatus = note?.task_status ?? null;
  useEffect(() => {
    const active = noteRef.current;
    if (!active) {
      setNodes([]);
      return;
    }
    let dead = false;
    getNeighborhood(active).then((rows) => {
      if (!dead) setNodes(rows.sort((a, b) => a.title.localeCompare(b.title)));
    });
    return () => {
      dead = true;
    };
  }, [noteId, noteTitle, version]);
  useEffect(() => {
    const active = noteRef.current;
    if (!active) {
      bodiesRef.current.clear();
      return;
    }
    const bodies = bodiesRef.current;
    const seen = new Set<string>();
    const upsert = (body: Omit<PeekBody, "x" | "y" | "sx" | "sy" | "spawned" | "phase" | "hoverT">) => {
      seen.add(body.key);
      const existing = bodies.get(body.key);
      if (existing) {
        Object.assign(existing, body);
      } else {
        bodies.set(body.key, {
          ...body,
          x: 0,
          y: 0,
          sx: 0,
          sy: 0,
          spawned: false,
          phase: hashPhase(body.key),
          hoverT: 0,
        });
      }
    };
    upsert({
      key: "center",
      node: null,
      title: active.title || t("untitled"),
      isTask: active.kind === "task",
      status: active.task_status,
      phantom: false,
      r: 3,
      tx: 0,
      ty: 0,
    });
    nodes.forEach((node, index) => {
      const angle = (index / nodes.length) * Math.PI * 2 - Math.PI / 2;
      const ring = nodes.length > 8 && index % 2 ? 0.62 : 1;
      upsert({
        key: node.key,
        node,
        title: node.title || t("untitled"),
        isTask: node.kind === "task",
        status: node.task_status,
        phantom: node.id === null,
        r: 2,
        tx: Math.cos(angle) * ring,
        ty: Math.sin(angle) * ring,
      });
    });
    for (const key of bodies.keys()) if (!seen.has(key)) bodies.delete(key);
  }, [nodes, noteId, noteTitle, noteKind, noteStatus, t]);
  useEffect(() => {
    if (!noteId || !visible) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let pal = readMapPalette();
    const themeWatch = new MutationObserver(() => {
      pal = readMapPalette();
    });
    themeWatch.observe(document.documentElement, { attributes: true });
    let running = true;
    let raf = 0;
    const frame = (now: number) => {
      if (!running) return;
      raf = requestAnimationFrame(frame);
      const width = canvas.parentElement?.clientWidth ?? 260;
      const height = canvas.parentElement?.clientHeight ?? 200;
      const dpr = window.devicePixelRatio || 1;
      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, width, height);
      const t = now / 1000;
      const cx = width / 2;
      const cy = height / 2 - 4;
      const radius = Math.min(width, height) / 2 - 32;
      const stretch = width > height * 1.6 ? 1.6 : 1;
      const mouse = mouseRef.current;
      let hovered: PeekBody | null = null;
      let hoveredD = Infinity;
      for (const body of bodiesRef.current.values()) {
        if (!body.spawned) {
          body.x = cx;
          body.y = cy;
          body.spawned = true;
        }
        const tx = cx + body.tx * radius * stretch;
        const ty = cy + body.ty * radius;
        body.x += (tx - body.x) * PHYS.spring;
        body.y += (ty - body.y) * PHYS.spring;
        const sx = body.x + bobX(t, body.phase, PHYS.bob.ampPeek);
        const sy = body.y + bobY(t, body.phase, PHYS.bob.ampPeek);
        const d = Math.hypot(sx - mouse.sx, sy - mouse.sy);
        if (mouse.inside && body.key !== "center" && d < 16 && d < hoveredD) {
          hovered = body;
          hoveredD = d;
        }
        body.sx = sx;
        body.sy = sy;
      }
      for (const body of bodiesRef.current.values()) {
        body.hoverT += ((body === hovered ? 1 : 0) - body.hoverT) * PHYS.hoverEase;
      }
      const center = bodiesRef.current.get("center");
      if (!center) return;
      for (const body of bodiesRef.current.values()) {
        if (body.key === "center") continue;
        const hot = body === hovered;
        const goalState =
          body.node?.relationship === "goal"
            ? body.node.dir === "in"
              ? body.status
              : center.status
            : null;
        drawEdge(ctx, {
          ax: center.sx,
          ay: center.sy,
          bx: body.sx,
          by: body.sy,
          color: body.node?.relationship === "goal" ? nodeColor(pal, true, goalState) : pal.link,
          alpha: body.node?.relationship === "goal" ? (hot ? 0.95 : 0.5) : hot ? 0.8 : 0.3,
          width: body.node?.relationship === "goal" ? (hot ? 1.9 : 1.4) : hot ? 1.6 : 1,
        });
      }
      ctx.globalAlpha = 1;
      for (const body of bodiesRef.current.values()) {
        const sx = body.sx;
        const sy = body.sy;
        const r = body.r + Math.round(body.hoverT * PHYS.hoverSwellPeek);
        const big = body.key === "center";
        drawNode(ctx, {
          x: sx,
          y: sy,
          r,
          cell: CELL_PX,
          color: nodeColor(pal, body.isTask, body.status),
          alpha: body.phantom ? 0.8 : big ? 1 : 0.9,
          phantom: body.phantom
            ? {
                radius: (r + body.hoverT) * CELL_PX * PHANTOM_RING,
                dots: PHANTOM_DOTS,
                color: pal.ink2,
                t,
              }
            : null,
        });
        ctx.globalAlpha = 1;
        drawLabel(ctx, {
          x: sx,
          y: sy + (r + 2) * CELL_PX + 9,
          text: body.title,
          size: 10,
          medium: big,
          color: big ? pal.ink : pal.ink2,
          maxChars: LABEL_MAX,
        });
      }
    };
    raf = requestAnimationFrame(frame);
    return () => {
      running = false;
      cancelAnimationFrame(raf);
      themeWatch.disconnect();
    };
  }, [noteId, nodes.length, visible]);
  const handleClick = (event: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    for (const body of bodiesRef.current.values()) {
      if (body.key === "center" || !body.node) continue;
      if (Math.abs(body.sx - x) < 14 && Math.abs(body.sy - y) < 14) {
        if (onPick) onPick({ id: body.node.id, title: body.node.title });
        else if (body.node.id) open(body.node.id);
        else void openByTitle(body.node.title);
        return;
      }
    }
  };
  if (!note) {
    return <p className="px-3 py-3 text-xs text-ink-2">{t("peekEmpty")}</p>;
  }
  const isTask = note.kind === "task";
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        data-node-peek
        className="min-h-0 flex-1"
        style={{
          backgroundImage: "radial-gradient(var(--dot-grid) 1px, transparent 1px)",
          backgroundSize: "22px 22px",
        }}
      >
        <canvas
          ref={canvasRef}
          onPointerMove={(event) => {
            const rect = event.currentTarget.getBoundingClientRect();
            mouseRef.current = {
              sx: event.clientX - rect.left,
              sy: event.clientY - rect.top,
              inside: true,
            };
          }}
          onPointerLeave={() => {
            mouseRef.current.inside = false;
          }}
          onClick={handleClick}
          className="block h-full w-full cursor-pointer"
        />
      </div>

      {card && (
        <div data-peek-card className="border-t border-line">
          <div className="px-3 py-2">
            <p className="truncate text-sm text-ink">
              {isTask && (
                <WorkIcon
                  goal={note.is_goal === 1}
                  noteId={note.id}
                  status={note.task_status}
                  className="mr-1 align-[-1px]"
                />
              )}
              {note.title || t("untitled")}
            </p>
            <p className="text-2xs text-ink-2">
              {t(note.word_count === 1 ? "peekWordsOne" : "peekWords", {
                n: note.word_count,
              })}{" "}
              · {t("peekLinked", { n: nodes.length })}
            </p>
          </div>
          {onExpand && (
            <>
              <div className={MENU.panelSeparator} />
              <div className={MENU.group}>
                <button
                  type="button"
                  data-peek-expand
                  onClick={onExpand}
                  className={`${BTN.actionRow} text-xs text-ink-2 hover:text-ink`}
                >
                  {t("openFullMap")}
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
