"use client";
import { observeWorkspaceCover, workspaceCovered } from "@/lib/workspace-visibility";
import { isComposingKey } from "@/lib/keyboard";
import { consumeMapTap } from "@/lib/map-touch";
import { CompactActions } from "./CompactActions";
import { useCompact, useCreationProject } from "@/lib/compact";
import { snippet } from "@/lib/text";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  applyArrangement,
  ARRANGE_BY_KEY,
  ARRANGE_OPTIONS,
  ARRANGE_CENTER,
  ARRANGE_ZOOM,
  ARRANGE_KEY,
  readArrangement,
  readSeed,
  type Arrangement,
} from "@/lib/arrange";
import { AVATAR_FORMS, readAvatarForm } from "@/components/AvatarNode";
import { MindSpotlight } from "@/components/MindSpotlight";
import { MaterialFilterPopout, ScopePopout } from "@/components/ScopeFilterPopouts";
import { useTaskColumn } from "@/lib/useTaskBoard";
import { NodePanelCard } from "@/components/NodePanelCard";
import { PixelIcon } from "@/components/PixelIcon";
import { Button } from "@/components/ui/Button";
import { PersistedIconToggle } from "@/components/ui/PersistedIconToggle";
import { getGraph, listDeclaredFolders, setGoal } from "@/lib/corpus";
import { ProjectBirth } from "@/components/ProjectBirth";
import { DeepField } from "@/components/DeepField";
import { createRoom, listRooms, setPinRoom, sweepEmptyRooms } from "@/lib/rooms";
import { clearPin, listPins, setPin } from "@/lib/pins";
import { CELL, hashPhase } from "@/lib/pixel";
import {
  DASH_RELATED,
  PHYS,
  bobX,
  bobY,
  drawEdge,
  drawLabel,
  drawNodeCaptions,
  type NodeCaption,
  drawMark,
  drawNode,
  mapScale,
  projectBody,
  nodeColor,
} from "@/lib/mapdraw";
import { useRouter } from "@/lib/router";
import { useActiveApps } from "@/lib/apps";
import { Popout } from "@/components/ui/Popout";
import { TabControlGroup } from "@/components/ui/TabControlGroup";
import { NODE_HINGE_LENGTH, pointNodePanel } from "@/lib/nodehinge";
import { buildSpaceLayout, type SpaceLayout, type SpaceNode } from "@/lib/space";
import {
  focusChoices,
  inProject,
  projectRoot,
  readFocusMode,
  readFocusScope,
  resolveScope,
  scopeGraph,
  writeFocusMode,
  writeFocusScope,
  type FocusChoice,
  type FocusMode,
  type FocusScope,
} from "@/lib/focus";
import { readMapPalette, type MapPalette } from "@/lib/theme";
import { canvasTypeFont } from "@/lib/typetheme";
import { tr, useLang, useT } from "@/lib/i18n";
import { LENSES, MIND } from "@/locales/mind";
import { BTN, DRAWER_CONTROL, MENU, TAB_CONTROL, TAB_HEADING } from "@/lib/ui";
import { useCorpus } from "@/lib/store";
import { useStoredToggle } from "@/lib/useStoredToggle";
import { EV } from "@/lib/events";
import { clearCard, headerFoot, visibleFrame, type MindInset } from "@/lib/mindframe";
import {
  MIND_FILTERS,
  MIND_SORTS,
  applyMindSort,
  filterMindGraph,
  mindFilterMatches,
  readMindFilter,
  readMindSort,
  writeMindFilter,
  writeMindSort,
  type MindFilter,
  type MindSort,
} from "@/lib/mindview";
const DEFAULT_EXTENT = 400;
const PHANTOM_DOTS = 12;
const PHANTOM_RING_SWELL = 1.4;
const SELECTION_DOTS = 16;
const LABEL_MAX = 34;
const MIND_VIEW_KEY = "om-mind-view";
const DEEP_FIELD_SPIN_KEY = "om-deepfield-spin";
const DEEP_FIELD_OUTLINES_KEY = "om-deepfield-outlines";
const DEEP_FIELD_CONNECTORS_KEY = "om-deepfield-connectors";
interface Body {
  node: SpaceNode;
  x: number;
  y: number;
  magX: number;
  magY: number;
  phase: number;
  hoverT: number;
  dim: number;
  sx: number;
  sy: number;
  ssx: number;
  ssy: number;
}
interface Selection {
  id: string;
  title: string;
  noteId: string | null;
  tier: string;
  isTask: boolean;
  status: "open" | "done" | null;
  pinned: boolean;
  isFolder?: boolean;
  memberCount?: number;
}
type PaneScopeMode = "same" | "all";
const ZERO_INSET: MindInset = { left: 0, top: 0 };
export function MindSpace({
  variant = "tab",
  onFull,
  onCollapse,
  onOpen,
  onPreview,
  drawerEditing = false,
  drawerNoteId = null,
  editorNoteId,
  mini = false,
  inset = ZERO_INSET,
}: {
  variant?: "pane" | "tab";
  onFull?: () => void;
  onCollapse?: () => void;
  onOpen?: () => void;
  onPreview?: (id: string) => void;
  drawerEditing?: boolean;
  drawerNoteId?: string | null;
  editorNoteId?: string | null;
  mini?: boolean;
  inset?: MindInset;
}) {
  const lang = useLang();
  const tm = useT(MIND);
  const drawerCovers = variant === "pane" && drawerEditing;
  const { active: compactLayout } = useCompact();
  const apps = useActiveApps();
  const lensName = (k: Arrangement) => tr(LENSES[k] ?? { en: ARRANGE_BY_KEY[k].label }, lang);
  const { ready, notes, open, openByTitle, version, refresh, activeId, startDraft, reportReadError } =
    useCorpus();
  const router = useRouter();
  const chatOn = apps.includes("chat");
  const [handoff] = useState(() => {
    if (variant !== "tab" || typeof window === "undefined") return null;
    try {
      const id = sessionStorage.getItem("om-mind-handoff");
      return id ? { id, scope: sessionStorage.getItem("om-mind-handoff-scope") } : null;
    } catch {
      return null;
    }
  });
  const [handoffFocusId, setHandoffFocusId] = useState(handoff?.id ?? null);
  const handoffScopeKey = handoff?.scope;
  const handoffScope = useMemo<FocusScope | null>(
    () =>
      handoffScopeKey === "loose"
        ? { kind: "loose" }
        : handoffScopeKey?.startsWith("project:")
          ? {
              kind: "project",
              folder: handoffScopeKey.slice("project:".length),
            }
          : null,
    [handoffScopeKey],
  );
  useEffect(() => {
    if (!handoffFocusId) return;
    try {
      sessionStorage.removeItem("om-mind-handoff");
      sessionStorage.removeItem("om-mind-handoff-scope");
    } catch {}
  }, [handoffFocusId]);
  const activeIdRef = useRef<string | null>(activeId);
  activeIdRef.current = activeId;
  const heldNoteId = variant === "pane" ? (editorNoteId === undefined ? activeId : editorNoteId) : null;
  const mapNotes = notes;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const insetRef = useRef(inset);
  useEffect(() => {
    insetRef.current = inset;
  }, [inset]);
  const [selection, setSelection] = useState<Selection | null>(null);
  const selectionColumn = useTaskColumn(selection?.noteId);
  const [counts, setCounts] = useState({ nodes: 0, links: 0 });
  const [built, setBuilt] = useState(0);
  const [arrange, setArrangeState] = useState<Arrangement>(() => readArrangement());
  const [hydrated, setHydrated] = useState(false);
  useLayoutEffect(() => setHydrated(true), []);
  const arrangeRef = useRef<Arrangement>(arrange);
  const setArrange = (next: Arrangement) => {
    arrangeRef.current = next;
    setArrangeState(next);
    try {
      localStorage.setItem(ARRANGE_KEY, next);
    } catch {}
    viewTarget.current = { ...ARRANGE_CENTER[next], k: ARRANGE_ZOOM[next] };
  };
  const [focusMode, setFocusModeState] = useState<FocusMode>(() =>
    handoffFocusId
      ? handoffScopeKey && handoffScopeKey !== "all"
        ? "focus"
        : "expanded"
      : readFocusMode(),
  );
  const [focusScope, setFocusScopeState] = useState<FocusScope | null>(() =>
    handoffFocusId && handoffScopeKey !== "all" ? handoffScope : readFocusScope(),
  );
  const [paneScopeMode, setPaneScopeMode] = useState<PaneScopeMode>("same");
  const [nodeFilter, setNodeFilterState] = useState<MindFilter>(() =>
    handoffFocusId ? "all" : readMindFilter(),
  );
  const [nodeSort, setNodeSortState] = useState<MindSort>(() => readMindSort());
  const [choices, setChoices] = useState<FocusChoice[]>([]);
  const [liveScope, setLiveScope] = useState<FocusScope | null>(() =>
    variant === "tab" && focusMode === "focus" ? focusScope : null,
  );
  const [fieldTravelRevision, setFieldTravelRevision] = useState(0);
  const paneScopeSubject = useMemo(() => {
    if (variant !== "pane" || paneScopeMode === "all") return null;
    const active = mapNotes.find((note) => note.id === activeId);
    if (!active) return null;
    return active.folder ? `project:${projectRoot(active.folder)}` : "loose";
  }, [activeId, mapNotes, paneScopeMode, variant]);
  const paneScope = useMemo<FocusScope | null>(() => {
    if (!paneScopeSubject) return null;
    return paneScopeSubject === "loose"
      ? { kind: "loose" }
      : { kind: "project", folder: paneScopeSubject.slice("project:".length) };
  }, [paneScopeSubject]);
  const scopeNotes = useMemo(() => {
    const scope = variant === "pane" ? paneScope : liveScope;
    if ((variant === "tab" && focusMode === "expanded") || !scope) return mapNotes;
    return mapNotes.filter((note) =>
      scope.kind === "loose" ? !note.folder : inProject(note.folder, scope.folder),
    );
  }, [focusMode, liveScope, mapNotes, paneScope, variant]);
  const spotlightNotes = useMemo(
    () =>
      variant === "pane"
        ? scopeNotes
        : scopeNotes.filter((note) => mindFilterMatches(note, nodeFilter)),
    [nodeFilter, scopeNotes, variant],
  );
  const setFocusMode = (next: FocusMode) => {
    setHandoffFocusId(null);
    if (next !== focusMode) setFieldTravelRevision((value) => value + 1);
    setFocusModeState(next);
    writeFocusMode(next);
    viewTarget.current = {
      ...ARRANGE_CENTER[arrangeRef.current],
      k: ARRANGE_ZOOM[arrangeRef.current],
    };
  };
  const setFocusScope = (next: FocusScope) => {
    setHandoffFocusId(null);
    const changed =
      focusScope === null ||
      focusScope.kind !== next.kind ||
      (focusScope.kind === "project" && next.kind === "project" && focusScope.folder !== next.folder);
    if (changed) setFieldTravelRevision((value) => value + 1);
    setFocusScopeState(next);
    writeFocusScope(next);
    viewTarget.current = {
      ...ARRANGE_CENTER[arrangeRef.current],
      k: ARRANGE_ZOOM[arrangeRef.current],
    };
  };
  const setNodeFilter = (next: MindFilter) => {
    if (next !== nodeFilter) setFieldTravelRevision((value) => value + 1);
    setNodeFilterState(next);
    writeMindFilter(next);
    viewTarget.current = {
      ...ARRANGE_CENTER[arrangeRef.current],
      k: ARRANGE_ZOOM[arrangeRef.current],
    };
  };
  const setNodeSort = (next: MindSort) => {
    setNodeSortState(next);
    writeMindSort(next);
    viewTarget.current = {
      ...ARRANGE_CENTER[arrangeRef.current],
      k: ARRANGE_ZOOM[arrangeRef.current],
    };
  };
  const focusBtnRef = useRef<HTMLButtonElement>(null);
  const paneScopeBtnRef = useRef<HTMLButtonElement>(null);
  const [projectBirthOpen, setProjectBirthOpen] = useState(false);
  const [deepField, setDeepField] = useState(() => {
    try {
      return typeof window !== "undefined" && localStorage.getItem(MIND_VIEW_KEY) === "field";
    } catch {
      return false;
    }
  });
  const [dfClosing, setDfClosing] = useState(false);
  const [fieldArrived, setFieldArrived] = useState(deepField);
  const [dfSpin, toggleDfSpin] = useStoredToggle(DEEP_FIELD_SPIN_KEY, "on", "off", false);
  const [dfOutlines, toggleDfOutlines] = useStoredToggle(DEEP_FIELD_OUTLINES_KEY, "on", "off", true);
  const [dfLineConnectors, toggleDfLineConnectors] = useStoredToggle(
    DEEP_FIELD_CONNECTORS_KEY,
    "lines",
    "particles",
    false,
  );
  const dfPlateFor = (theme: string) => {
    try {
      const stored = localStorage.getItem(`om-deepfield-plate-${theme}`);
      if (stored === "on") return true;
      if (stored === "off") return false;
    } catch {}
    return theme === "dark";
  };
  const [dfPlate, setDfPlate] = useState(() =>
    typeof document === "undefined"
      ? false
      : dfPlateFor(document.documentElement.dataset.theme === "dark" ? "dark" : "light"),
  );
  useEffect(() => {
    const watch = new MutationObserver(() => {
      setDfPlate(dfPlateFor(document.documentElement.dataset.theme === "dark" ? "dark" : "light"));
    });
    watch.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => watch.disconnect();
  }, []);
  const toggleDfPlate = () => {
    setDfPlate((v) => {
      const theme = document.documentElement.dataset.theme === "dark" ? "dark" : "light";
      try {
        localStorage.setItem(`om-deepfield-plate-${theme}`, v ? "off" : "on");
      } catch {}
      return !v;
    });
  };
  const dfApiRef = useRef<import("@/components/DeepField").DeepFieldApi | null>(null);
  const dfTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chooseDeepField = (next: boolean) => {
    if (dfTimer.current) clearTimeout(dfTimer.current);
    setArrangeOpen(false);
    setFieldArrived(false);
    try {
      localStorage.setItem(MIND_VIEW_KEY, next ? "field" : "map");
    } catch {}
    if (next) {
      setDfClosing(false);
      setDeepField(true);
      return;
    }
    if (!deepField) return;
    setDfClosing(true);
    dfTimer.current = setTimeout(() => {
      setDeepField(false);
      setDfClosing(false);
    }, 220);
  };
  const toggleDeepField = () => chooseDeepField(!deepField || dfClosing);
  const startHereRef = useRef<(() => void) | null>(null);
  const emptyProjectRef = useRef(false);
  const ghostLabelRef = useRef("");
  useEffect(() => {
    ghostLabelRef.current = tm("firstNoteGhost");
  });
  const clearSelectRef = useRef<(() => void) | null>(null);
  const [focusOpen, setFocusOpen] = useState(false);
  const [focusAnchor, setFocusAnchor] = useState<{
    left: number;
    right: number;
    top: number;
    bottom: number;
  } | null>(null);
  const [paneScopeOpen, setPaneScopeOpen] = useState(false);
  const [paneScopeAnchor, setPaneScopeAnchor] = useState<{
    left: number;
    right: number;
    top: number;
    bottom: number;
  } | null>(null);
  const filterBtnRef = useRef<HTMLButtonElement>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const [filterAnchor, setFilterAnchor] = useState<{
    left: number;
    right: number;
    top: number;
    bottom: number;
  } | null>(null);
  const sortBtnRef = useRef<HTMLButtonElement>(null);
  const [sortOpen, setSortOpen] = useState(false);
  const [sortAnchor, setSortAnchor] = useState<{
    left: number;
    right: number;
    top: number;
    bottom: number;
  } | null>(null);
  const [arrangeOpen, setArrangeOpen] = useState(false);
  const arrangeBtnRef = useRef<HTMLButtonElement>(null);
  const floorMapToolsRef = useRef<HTMLSpanElement>(null);
  const floorFieldToolsRef = useRef<HTMLSpanElement>(null);
  const [floorToolsWidth, setFloorToolsWidth] = useState<number | null>(null);
  const [arrangeAnchor, setArrangeAnchor] = useState<{
    left: number;
    right: number;
    top: number;
    bottom: number;
  } | null>(null);
  const newBtnRef = useRef<HTMLButtonElement>(null);
  const newChatRef = useRef<HTMLButtonElement>(null);
  const [newOpen, setNewOpen] = useState(false);
  const [newChatInMenu, setNewChatInMenu] = useState(false);
  const [newAnchor, setNewAnchor] = useState<{
    left: number;
    right: number;
    top: number;
    bottom: number;
  } | null>(null);
  const [goals, setGoals] = useState(0);
  const [roomDraft, setRoomDraft] = useState("");
  const [panelMsg, setPanelMsg] = useState<string | null>(null);
  const [spot, setSpot] = useState("");
  const [spotPal, setSpotPal] = useState<string | null>(null);
  const [chromeHidden, setChromeHidden] = useState(false);
  useEffect(
    () => () => {
      window.dispatchEvent(new CustomEvent(EV.mindUi, { detail: false }));
    },
    [],
  );
  useEffect(() => {
    const restore = () => setChromeHidden(false);
    window.addEventListener(EV.mindUiRestore, restore);
    return () => window.removeEventListener(EV.mindUiRestore, restore);
  }, []);
  const stillRef = useRef(false);
  useEffect(() => {
    stillRef.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }, []);
  const [pinned, setPinned] = useState(0);
  const [layoutNonce, setLayoutNonce] = useState(0);
  const bumpLayout = useCallback(() => setLayoutNonce((n) => n + 1), []);
  const layoutRef = useRef<SpaceLayout | null>(null);
  const bodiesRef = useRef<Map<string, Body>>(new Map());
  const palRef = useRef<MapPalette | null>(null);
  const viewRef = useRef({
    ...ARRANGE_CENTER[readArrangement()],
    k: ARRANGE_ZOOM[readArrangement()],
    vx: 0,
    vy: 0,
  });
  const viewTarget = useRef<{
    x: number;
    y: number;
    k: number;
  } | null>(null);
  const mouseRef = useRef({ sx: 0, sy: 0, inside: false });
  const selectedRef = useRef<string | null>(null);
  const focusRef = useRef<Set<string> | null>(null);
  const avatarRef = useRef(0);
  useEffect(() => {
    avatarRef.current = readAvatarForm();
    const sync = () => {
      avatarRef.current = readAvatarForm();
    };
    window.addEventListener(EV.avatar, sync);
    return () => window.removeEventListener(EV.avatar, sync);
  }, []);
  const spotRef = useRef<Set<string> | null>(null);
  const nodeFilterRef = useRef<MindFilter>(variant === "pane" ? "all" : nodeFilter);
  nodeFilterRef.current = variant === "pane" ? "all" : nodeFilter;
  const nodeSortRef = useRef(nodeSort);
  nodeSortRef.current = nodeSort;
  const roomsRef = useRef<Map<string, string>>(new Map());
  const selectByIdRef = useRef<((id: string) => void) | null>(null);
  const pinsRef = useRef<Map<string, import("@/lib/pins").Pin>>(new Map());
  const positionPanelRef = useRef<(() => void) | null>(null);
  const draggingRef = useRef<string | null>(null);
  const onOpenRef = useRef(onOpen);
  onOpenRef.current = onOpen;
  const onPreviewRef = useRef(onPreview);
  onPreviewRef.current = onPreview;
  useLayoutEffect(() => {
    if (selection) positionPanelRef.current?.();
  }, [selection]);
  const openNote = useCallback(
    (sel: Selection) => {
      if (sel.noteId && onPreviewRef.current) {
        onPreviewRef.current(sel.noteId);
        return;
      }
      if (sel.noteId) open(sel.noteId);
      else void openByTitle(sel.title);
      if (variant === "tab") onOpenRef.current?.();
    },
    [open, openByTitle, variant],
  );
  useEffect(() => {
    if (!ready) return;
    let dead = false;
    void (async () => {
      const stored = await Promise.all([
        getGraph(),
        listPins(),
        listRooms(),
        listDeclaredFolders().catch(() => []),
      ]).catch((error) => {
        if (!dead) reportReadError(error);
        return null;
      });
      if (dead || !stored) return;
      const [graph, pins, roomRows, declared] = stored;
      setChoices(focusChoices(graph, declared));
      const paneContext = variant === "pane";
      const scope = paneContext
        ? paneScope
        : focusMode === "expanded"
          ? null
          : resolveScope(graph, activeIdRef.current, declared, focusScope);
      setLiveScope(scope);
      const scoped = scope ? scopeGraph(graph, scope) : graph;
      const effectiveFilter = paneContext ? "all" : nodeFilter;
      const filtered = filterMindGraph(scoped, effectiveFilter);
      const focusedProject = scope?.kind === "project" ? scope.folder : null;
      const layout = buildSpaceLayout(filtered, {
        pins,
        projectNodes: (scope === null || focusedProject !== null) && effectiveFilter === "all",
        projectRoots: effectiveFilter === "all" && focusedProject ? [focusedProject] : undefined,
      });
      applyArrangement(layout, arrange, readSeed());
      applyMindSort(layout, filtered, nodeSort);
      layoutRef.current = layout;
      pinsRef.current = pins;
      roomsRef.current = new Map(roomRows.map((r) => [r.id, r.name]));
      setGoals(layout.goalCount);
      setPinned(layout.pinnedCount);
      setCounts({
        nodes: layout.nodes.filter((n) => !n.isFolder).length - 1,
        links: layout.edges.filter((e) => e.type !== "spoke").length,
      });
      const bodies = bodiesRef.current;
      const seen = new Set<string>();
      for (const node of layout.nodes) {
        seen.add(node.id);
        const existing = bodies.get(node.id);
        if (existing) {
          if (
            variant === "pane" &&
            selectedRef.current === node.id &&
            (existing.node.tx !== node.tx || existing.node.ty !== node.ty)
          ) {
            const aim = viewTarget.current ?? viewRef.current;
            if (Math.hypot(aim.x - existing.node.tx, aim.y - existing.node.ty) < 1) {
              viewTarget.current = { x: node.tx, y: node.ty, k: aim.k };
            }
          }
          existing.node = node;
        } else {
          bodies.set(node.id, {
            node,
            x: 0,
            y: 0,
            magX: 0,
            magY: 0,
            phase: hashPhase(node.id),
            hoverT: 0,
            dim: 1,
            sx: 0,
            sy: 0,
            ssx: 0,
            ssy: 0,
          });
        }
      }
      for (const id of bodies.keys()) if (!seen.has(id)) bodies.delete(id);
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        for (const b of bodies.values()) {
          b.x = b.node.tx;
          b.y = b.node.ty;
        }
      }
      const sel = selectedRef.current;
      if (sel && !bodies.has(sel)) {
        selectedRef.current = null;
        focusRef.current = null;
        setSelection(null);
      } else if (sel) {
        const nd = bodies.get(sel)!.node;
        setSelection({
          id: nd.id,
          title: nd.title,
          noteId: nd.noteId,
          tier: nd.tier,
          isTask: nd.isTask,
          status: nd.status,
          pinned: Boolean(nd.pinned),
          isFolder: nd.isFolder,
          memberCount: nd.memberCount,
        });
      }
      setBuilt((n) => n + 1);
    })();
    return () => {
      dead = true;
    };
  }, [
    ready,
    reportReadError,
    version,
    layoutNonce,
    arrange,
    focusMode,
    focusScope,
    paneScope,
    variant,
    nodeFilter,
    nodeSort,
  ]);
  useEffect(() => {
    setPanelMsg(null);
    const noteId = selection?.noteId;
    const roomId = noteId ? pinsRef.current.get(noteId)?.room_id : null;
    setRoomDraft(roomId ? (roomsRef.current.get(roomId) ?? "") : "");
  }, [selection?.id, selection?.noteId, selection?.pinned]);
  const spotlightMatches = useMemo(() => {
    const q = spot.trim().toLowerCase();
    if (q.length < 2) return null;
    const hit = new Set<string>();
    for (const note of spotlightNotes) {
      const title = (note.title || "").toLowerCase();
      if (title.includes(q) || note.content_md.toLowerCase().includes(q)) {
        hit.add(note.id);
      }
    }
    return hit;
  }, [spot, spotlightNotes]);
  useEffect(() => {
    spotRef.current = spotlightMatches;
  }, [spotlightMatches]);
  useEffect(() => {
    if (variant !== "tab" || mini) return;
    const onKey = (event: KeyboardEvent) => {
      if (isComposingKey(event)) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key.length !== 1 || event.key === " ") return;
      const el = document.activeElement;
      if (
        el instanceof HTMLElement &&
        (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)
      )
        return;
      if (
        document.querySelector(
          "[data-search-overlay],[data-bell-panel],[data-onboarding],[data-settings-close],[data-context-menu]",
        )
      )
        return;
      event.preventDefault();
      setSpotPal(event.key);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [variant, mini]);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    palRef.current = readMapPalette();
    const themeWatch = new MutationObserver(() => {
      palRef.current = readMapPalette();
    });
    themeWatch.observe(document.documentElement, { attributes: true });
    let sizedDpr = 0;
    let needResize = true;
    const ZOOM_DPR_CAP = 1.5;
    let pinchActive = false;
    let zoomQualityUntil = 0;
    const desiredDpr = (now = performance.now()) => {
      const native = window.devicePixelRatio || 1;
      return pinchActive || now < zoomQualityUntil ? Math.min(native, ZOOM_DPR_CAP) : native;
    };
    const doResize = (now = performance.now()) => {
      const rect = canvas.getBoundingClientRect();
      const dpr = desiredDpr(now);
      const w = Math.round(rect.width * dpr);
      const h = Math.round(rect.height * dpr);
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      sizedDpr = dpr;
      needResize = false;
    };
    doResize();
    const ro = new ResizeObserver(() => {
      needResize = true;
    });
    ro.observe(canvas);
    const viewBox = () => {
      const dpr = sizedDpr || 1;
      return visibleFrame(canvas.width / dpr, canvas.height / dpr, insetRef.current);
    };
    let down = false;
    let dragged = false;
    let lx = 0;
    let ly = 0;
    const screenScale = () => {
      const { vw, vh } = viewBox();
      return mapScale(vw, vh, layoutRef.current?.extent ?? DEFAULT_EXTENT, viewRef.current.k);
    };
    const ghost = {
      openT: 0,
      sx: -9999,
      sy: -9999,
      live: false,
      phase: hashPhase("@first-note"),
    };
    const pickBody = (sx: number, sy: number): Body | null => {
      let best: Body | null = null;
      let bestD = Infinity;
      const scale = screenScale();
      for (const body of bodiesRef.current.values()) {
        const d = Math.hypot(body.sx - sx, body.sy - sy);
        const hitR = Math.max(14, body.node.r * CELL * scale + 8);
        if (d < hitR && d < bestD) {
          bestD = d;
          best = body;
        }
      }
      return best;
    };
    selectByIdRef.current = (id: string) => {
      const body = bodiesRef.current.get(id);
      if (body) select(body);
    };
    clearSelectRef.current = () => select(null);
    const select = (body: Body | null) => {
      if (!body) {
        selectedRef.current = null;
        focusRef.current = null;
        setSelection(null);
        return;
      }
      selectedRef.current = body.node.id;
      const focus = new Set<string>([body.node.id, "center"]);
      for (const edge of layoutRef.current?.edges ?? []) {
        if (edge.a === body.node.id) focus.add(edge.b);
        if (edge.b === body.node.id) focus.add(edge.a);
      }
      focusRef.current = focus;
      setSelection({
        id: body.node.id,
        title: body.node.title,
        noteId: body.node.noteId,
        tier: body.node.tier,
        isTask: body.node.isTask,
        status: body.node.status,
        pinned: Boolean(body.node.pinned),
        isFolder: body.node.isFolder,
        memberCount: body.node.memberCount,
      });
      viewTarget.current = {
        x: body.node.tx,
        y: body.node.ty,
        k: Math.max(viewRef.current.k, PHYS.camera.flyK),
      };
    };
    const pointers = new Map<
      number,
      {
        x: number;
        y: number;
      }
    >();
    let panId: number | null = null;
    let lastMoveAt = 0;
    let pinchDist = 0;
    let pinchMid = { x: 0, y: 0 };
    let pinchDirty = false;
    let gestureOrigin = { left: 0, top: 0 };
    let wheelDirty = false;
    let wheelLogFactor = 0;
    let wheelClient = { x: 0, y: 0 };
    const stopInertia = () => {
      viewRef.current.vx = 0;
      viewRef.current.vy = 0;
    };
    const pinchState = () => {
      const [a, b] = [...pointers.values()];
      if (!a || !b) return null;
      return {
        dist: Math.hypot(a.x - b.x, a.y - b.y),
        mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      };
    };
    const zoomAt = (sx: number, sy: number, factor: number) => {
      const v = viewRef.current;
      const { cx, cy } = viewBox();
      const before = screenScale();
      const wx = (sx - cx) / before + v.x;
      const wy = (sy - cy) / before + v.y;
      v.k = Math.min(PHYS.zoom.max, Math.max(PHYS.zoom.min, v.k * factor));
      const after = screenScale();
      v.x = wx - (sx - cx) / after;
      v.y = wy - (sy - cy) / after;
      viewTarget.current = null;
    };
    const applyPendingPinch = () => {
      if (!pinchDirty || !pinchActive) return;
      pinchDirty = false;
      const state = pinchState();
      if (!state || pinchDist <= 0) return;
      const factor = Math.pow(state.dist / pinchDist, 0.9);
      zoomAt(state.mid.x - gestureOrigin.left, state.mid.y - gestureOrigin.top, factor);
      const scale = screenScale();
      viewRef.current.x -= (state.mid.x - pinchMid.x) / scale;
      viewRef.current.y -= (state.mid.y - pinchMid.y) / scale;
      pinchDist = state.dist;
      pinchMid = state.mid;
    };
    const applyPendingWheel = () => {
      if (!wheelDirty) return;
      wheelDirty = false;
      const rect = canvas.getBoundingClientRect();
      const log = Math.max(-0.7, Math.min(0.7, wheelLogFactor));
      wheelLogFactor = 0;
      zoomAt(wheelClient.x - rect.left, wheelClient.y - rect.top, Math.exp(log));
    };
    const onPointerDown = (event: PointerEvent) => {
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      canvas.setPointerCapture(event.pointerId);
      stopInertia();
      viewTarget.current = null;
      if (pointers.size === 1) {
        panId = event.pointerId;
        down = true;
        dragged = false;
        lx = event.clientX;
        ly = event.clientY;
        lastMoveAt = event.timeStamp;
        const rect = canvas.getBoundingClientRect();
        gestureOrigin = { left: rect.left, top: rect.top };
        const hit = pickBody(event.clientX - rect.left, event.clientY - rect.top);
        draggingRef.current =
          arrangeRef.current === "weave" && hit && hit.node.tier !== "center" && hit.node.noteId
            ? hit.node.id
            : null;
      } else if (pointers.size === 2) {
        const rect = canvas.getBoundingClientRect();
        gestureOrigin = { left: rect.left, top: rect.top };
        const state = pinchState();
        if (state) {
          pinchDist = state.dist;
          pinchMid = state.mid;
        }
        down = false;
        dragged = true;
        pinchActive = true;
        pinchDirty = false;
        needResize = true;
        draggingRef.current = null;
      }
    };
    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType === "mouse") {
        const rect = canvas.getBoundingClientRect();
        mouseRef.current = {
          sx: event.clientX - rect.left,
          sy: event.clientY - rect.top,
          inside: true,
        };
      }
      if (!pointers.has(event.pointerId)) return;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pointers.size >= 2) {
        pinchDirty = true;
        return;
      }
      if (!down || event.pointerId !== panId) return;
      const dx = event.clientX - lx;
      const dy = event.clientY - ly;
      if (Math.abs(dx) + Math.abs(dy) > PHYS.dragThreshold) dragged = true;
      if (!dragged) return;
      const scale = screenScale();
      const heldId = draggingRef.current;
      if (heldId) {
        const held = bodiesRef.current.get(heldId);
        if (held) {
          held.node.tx += dx / scale;
          held.node.ty += dy / scale;
          held.node.pinned = true;
          held.x = held.node.tx;
          held.y = held.node.ty;
        }
        lx = event.clientX;
        ly = event.clientY;
        return;
      }
      viewRef.current.x -= dx / scale;
      viewRef.current.y -= dy / scale;
      const dt = Math.max(8, event.timeStamp - lastMoveAt);
      const maxV = 6 / scale;
      viewRef.current.vx = Math.max(-maxV, Math.min(maxV, -dx / scale / dt));
      viewRef.current.vy = Math.max(-maxV, Math.min(maxV, -dy / scale / dt));
      lastMoveAt = event.timeStamp;
      lx = event.clientX;
      ly = event.clientY;
    };
    const endPointer = (event: PointerEvent) => {
      if (pinchActive && pinchDirty) applyPendingPinch();
      const wasPan = event.pointerId === panId;
      const wasDrag = dragged;
      pointers.delete(event.pointerId);
      if (pointers.size < 2) {
        pinchDist = 0;
        pinchDirty = false;
        pinchActive = false;
        needResize = true;
      }
      if (pointers.size === 1) {
        draggingRef.current = null;
        const [id] = [...pointers.keys()];
        const p = id !== undefined ? pointers.get(id) : undefined;
        if (id !== undefined && p) {
          panId = id;
          lx = p.x;
          ly = p.y;
          lastMoveAt = event.timeStamp;
          down = true;
          dragged = true;
        }
        return;
      }
      if (pointers.size === 0) {
        down = false;
        panId = null;
        const heldId = draggingRef.current;
        draggingRef.current = null;
        if (heldId && wasDrag) {
          const held = bodiesRef.current.get(heldId);
          const noteId = held?.node.noteId;
          if (held && noteId) {
            void setPin(noteId, held.node.tx, held.node.ty)
              .then(() => {
                pinsRef.current.set(noteId, {
                  note_id: noteId,
                  x: held.node.tx,
                  y: held.node.ty,
                  room_id: pinsRef.current.get(noteId)?.room_id ?? null,
                });
                setPinned(pinsRef.current.size);
              })
              .catch(() => {
                held.node.pinned = false;
                pinsRef.current.delete(noteId);
                setPinned(pinsRef.current.size);
                setLayoutNonce((n) => n + 1);
              });
          }
          stopInertia();
          dragged = false;
          return;
        }
        if (event.timeStamp - lastMoveAt > 80) stopInertia();
        if (event.pointerType !== "mouse") mouseRef.current.inside = false;
        dragged = false;
        if (wasPan && !wasDrag) {
          const rect = canvas.getBoundingClientRect();
          const sx = event.clientX - rect.left;
          const sy = event.clientY - rect.top;
          if (ghost.live) {
            const scale = screenScale();
            const hr = Math.max(18, 5 * CELL * scale);
            if (Math.hypot(ghost.sx - sx, ghost.sy - sy) < hr) {
              startHereRef.current?.();
              return;
            }
          }
          select(pickBody(sx, sy));
        }
      }
    };
    const onPointerUp = (event: PointerEvent) => endPointer(event);
    const onPointerCancel = (event: PointerEvent) => {
      pointers.delete(event.pointerId);
      if (pointers.size < 2) {
        pinchDist = 0;
        pinchDirty = false;
        pinchActive = false;
        needResize = true;
      }
      if (pointers.size === 0) {
        down = false;
        panId = null;
        dragged = false;
        draggingRef.current = null;
        stopInertia();
        mouseRef.current.inside = false;
      }
    };
    const onPointerLeave = () => {
      mouseRef.current.inside = false;
    };
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const px = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
      const gain = event.ctrlKey ? 0.008 : 0.0022;
      const factor = Math.min(1.4, Math.max(0.7, Math.exp(-px * gain)));
      wheelLogFactor += Math.log(factor);
      wheelClient = { x: event.clientX, y: event.clientY };
      wheelDirty = true;
      zoomQualityUntil = performance.now() + 120;
      needResize = true;
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (isComposingKey(event)) return;
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (!mouseRef.current.inside) return;
      if (selectedRef.current) {
        select(null);
      }
    };
    canvas.addEventListener("touchend", consumeMapTap, { passive: false });
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerCancel);
    canvas.addEventListener("pointerleave", onPointerLeave);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("keydown", onKeyDown);
    const anchorOn = (id: string) => {
      const layout = layoutRef.current;
      const body = bodiesRef.current.get(id);
      if (!layout || !body) return null;
      const { cw, ch, ...box } = viewBox();
      const { ax, ay, scale } = projectBody(body, viewRef.current, layout.extent, box);
      return {
        ax,
        ay,
        cw,
        ch,
        cellPx: Math.max(1.5, CELL * scale),
        nodeRadius: Math.max(8, (body.node.r + 3) * Math.max(1.5, CELL * scale)),
        inset: insetRef.current,
      };
    };
    const seat = (el: HTMLElement, px: number, py: number) => {
      el.style.transform = `translate(${Math.round(px)}px, ${Math.round(py)}px)`;
    };
    const positionPanel = () => {
      const panel = panelRef.current;
      const id = selectedRef.current;
      if (!panel || !id) return;
      const at = anchorOn(id);
      if (!at) return;
      const pw = panel.offsetWidth || 240;
      const ph = panel.offsetHeight || 96;
      const GAP = at.nodeRadius + NODE_HINGE_LENGTH;
      let px = at.ax - pw / 2;
      let py = at.ay + GAP;
      const floor = at.ch - (at.inset.bottom ?? 0) - 8;
      if (py + ph > floor) py = at.ay - GAP - ph;
      if (px + pw > at.cw - (at.inset.right ?? 0) - 8) px = at.cw - (at.inset.right ?? 0) - 8 - pw;
      if (px < at.inset.left + 8) px = at.inset.left + 8;
      const top = Math.max(at.inset.top, headerFoot(panel));
      if (py < top + 8) py = top + 8;
      const toolbar = document.documentElement.dataset.duo
        ? panel.parentElement?.querySelector<HTMLElement>(
            ":scope > :is([data-space-floor], [data-space-pane-floor])",
          )
        : null;
      ({ px, py } = clearCard(
        { px, py, pw, ph },
        { ax: at.ax, ay: at.ay, gap: GAP },
        { ...at.inset, top },
        at.cw,
        at.ch,
        toolbar?.offsetHeight ? toolbar.offsetTop : null,
      ));
      const below = py >= at.ay;
      pointNodePanel(
        panel,
        below ? "top" : "bottom",
        at.ax - px,
        (below ? at.ay + at.nodeRadius : at.ay - at.nodeRadius) - py,
        pw,
        ph,
      );
      seat(panel, px, py);
    };
    positionPanelRef.current = positionPanel;
    const CHIP_ENTER = 8;
    const CHIP_EXIT = 26;
    let heldChip: {
      key: string;
      why: string;
    } | null = null;
    let running = true;
    let raf = 0;
    let lastFrameAt = 0;
    let lastPaintAt = 0;
    let bodiesLive = true;
    const AMBIENT_MS = 50;
    let lastInsetLeft = insetRef.current.left;
    let lastInsetTop = insetRef.current.top;
    let lastInsetRight = insetRef.current.right ?? 0;
    let lastInsetBottom = insetRef.current.bottom ?? 0;
    let lastBandAxis = insetRef.current.band?.axis ?? null;
    let insetMotionUntil = 0;
    const frame = (now: number) => {
      if (!running) return;
      raf = requestAnimationFrame(frame);
      const vGate = viewRef.current;
      const targetDpr = desiredDpr(now);
      const liveInset = insetRef.current;
      if (
        liveInset.left !== lastInsetLeft ||
        liveInset.top !== lastInsetTop ||
        (liveInset.right ?? 0) !== lastInsetRight ||
        (liveInset.bottom ?? 0) !== lastInsetBottom ||
        (liveInset.band?.axis ?? null) !== lastBandAxis
      ) {
        lastInsetLeft = liveInset.left;
        lastInsetTop = liveInset.top;
        lastInsetRight = liveInset.right ?? 0;
        lastInsetBottom = liveInset.bottom ?? 0;
        lastBandAxis = liveInset.band?.axis ?? null;
        insetMotionUntil = now + 100;
      }
      const interacting =
        needResize ||
        targetDpr !== sizedDpr ||
        now < insetMotionUntil ||
        pinchActive ||
        pinchDirty ||
        wheelDirty ||
        Boolean(viewTarget.current) ||
        down ||
        Boolean(draggingRef.current) ||
        vGate.vx !== 0 ||
        vGate.vy !== 0 ||
        mouseRef.current.inside ||
        bodiesLive;
      if (!interacting && now - lastPaintAt < AMBIENT_MS) return;
      lastPaintAt = now;
      if (needResize || targetDpr !== sizedDpr) doResize(now);
      applyPendingPinch();
      applyPendingWheel();
      const dpr = sizedDpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = false;
      const cw = canvas.width / dpr;
      const ch = canvas.height / dpr;
      ctx.clearRect(0, 0, cw, ch);
      const layout = layoutRef.current;
      const pal = palRef.current;
      if (!layout || !pal) return;
      const t = now / 1000;
      const v = viewRef.current;
      const frameMs = lastFrameAt ? Math.min(50, now - lastFrameAt) : 16;
      lastFrameAt = now;
      const vt = viewTarget.current;
      if (vt) {
        v.x += (vt.x - v.x) * PHYS.camera.flyEase;
        v.y += (vt.y - v.y) * PHYS.camera.flyEase;
        v.k += (vt.k - v.k) * PHYS.camera.flyEase;
        if (Math.abs(vt.x - v.x) < 0.5 && Math.abs(vt.y - v.y) < 0.5 && Math.abs(vt.k - v.k) < 0.01)
          viewTarget.current = null;
      } else if (!down) {
        v.x += v.vx * frameMs;
        v.y += v.vy * frameMs;
        const decay = Math.pow(PHYS.camera.inertiaDecay, frameMs / 16);
        v.vx *= decay;
        v.vy *= decay;
        if (Math.abs(v.vx) < 0.0005) v.vx = 0;
        if (Math.abs(v.vy) < 0.0005) v.vy = 0;
      }
      const bound = layout.extent * PHYS.camera.flingBound;
      if (v.x < -bound || v.x > bound) {
        v.x = Math.max(-bound, Math.min(bound, v.x));
        v.vx = 0;
      }
      if (v.y < -bound || v.y > bound) {
        v.y = Math.max(-bound, Math.min(bound, v.y));
        v.vy = 0;
      }
      const { vw, vh, cx, cy } = viewBox();
      const scale = mapScale(vw, vh, layout.extent, v.k);
      const toScreen = (wx: number, wy: number): [number, number] => [
        (wx - v.x) * scale + cx,
        (wy - v.y) * scale + cy,
      ];
      const mouse = mouseRef.current;
      const mw = {
        x: (mouse.sx - cx) / scale + v.x,
        y: (mouse.sy - cy) / scale + v.y,
      };
      const bodies = bodiesRef.current;
      let hovered: Body | null = null;
      let hoveredD = Infinity;
      let live = false;
      for (const body of bodies.values()) {
        body.x += (body.node.tx - body.x) * PHYS.spring;
        body.y += (body.node.ty - body.y) * PHYS.spring;
        if (
          Math.abs(body.node.tx - body.x) > 0.05 ||
          Math.abs(body.node.ty - body.y) > 0.05 ||
          Math.abs(body.magX) > 0.05 ||
          Math.abs(body.magY) > 0.05 ||
          (body.hoverT > 0.01 && body.hoverT < 0.99)
        )
          live = true;
        let wantMagX = 0;
        let wantMagY = 0;
        if (mouse.inside && body.node.tier !== "center") {
          const dx = body.x - mw.x;
          const dy = body.y - mw.y;
          const d = Math.hypot(dx, dy);
          const R = PHYS.magnet.radius;
          if (d > 0.001 && d < R) {
            const falloff = (R - d) / R;
            const f = Math.min(d * PHYS.magnet.pull, falloff * falloff * PHYS.magnet.gain);
            wantMagX = (-dx / d) * f;
            wantMagY = (-dy / d) * f;
          }
        }
        body.magX += (wantMagX - body.magX) * PHYS.magnet.ease;
        body.magY += (wantMagY - body.magY) * PHYS.magnet.ease;
        [body.sx, body.sy] = toScreen(
          body.x + bobX(t, body.phase, PHYS.bob.amp) + body.magX,
          body.y + bobY(t, body.phase, PHYS.bob.amp) + body.magY,
        );
        [body.ssx, body.ssy] = toScreen(body.x, body.y);
        const d = Math.hypot(body.sx - mouse.sx, body.sy - mouse.sy);
        const hitR = Math.max(12, body.node.r * CELL * scale + 8);
        if (mouse.inside && d < hitR && d < hoveredD) {
          hovered = body;
          hoveredD = d;
        }
      }
      for (const body of bodies.values()) {
        const want = body === hovered ? 1 : 0;
        body.hoverT += (want - body.hoverT) * PHYS.hoverEase;
        const focus = focusRef.current;
        const spotSet = spotRef.current;
        const inFocus = !focus || focus.has(body.node.id);
        const inSpot =
          body.node.tier === "center" || (body.node.noteId !== null && spotSet?.has(body.node.noteId));
        const dimWant = (spotSet ? inSpot : inFocus) ? 1 : PHYS.dimTo;
        body.dim += (dimWant - body.dim) * PHYS.dimEase;
        if (Math.abs(dimWant - body.dim) > 0.01) live = true;
      }
      bodiesLive = live;
      const roomBounds = new Map<
        string,
        {
          x0: number;
          y0: number;
          x1: number;
          y1: number;
        }
      >();
      for (const body of bodies.values()) {
        const noteId = body.node.noteId;
        if (!noteId) continue;
        const pin = pinsRef.current.get(noteId);
        if (!pin?.room_id) continue;
        const b = roomBounds.get(pin.room_id) ?? {
          x0: Infinity,
          y0: Infinity,
          x1: -Infinity,
          y1: -Infinity,
        };
        b.x0 = Math.min(b.x0, body.sx);
        b.y0 = Math.min(b.y0, body.sy);
        b.x1 = Math.max(b.x1, body.sx);
        b.y1 = Math.max(b.y1, body.sy);
        roomBounds.set(pin.room_id, b);
      }
      for (const [roomId, b] of roomBounds) {
        const name = roomsRef.current.get(roomId);
        if (!name) continue;
        const pad = 30;
        ctx.strokeStyle = pal.ink2;
        ctx.globalAlpha = 0.3;
        ctx.lineWidth = 1;
        ctx.setLineDash([5, 5]);
        ctx.strokeRect(
          Math.round(b.x0 - pad) + 0.5,
          Math.round(b.y0 - pad) + 0.5,
          Math.round(b.x1 - b.x0 + pad * 2),
          Math.round(b.y1 - b.y0 + pad * 2),
        );
        ctx.setLineDash([]);
        drawLabel(ctx, {
          x: (b.x0 + b.x1) / 2,
          y: b.y0 - pad - 6,
          text: name,
          size: 10,
          medium: true,
          color: pal.ink2,
          alpha: 0.75,
        });
        ctx.globalAlpha = 1;
      }
      const edgeDistances = new Map<
        string,
        {
          d: number;
          why: string;
          x: number;
          y: number;
        }
      >();
      let nearestKey: string | null = null;
      let nearestD = Infinity;
      const edgeQuiet = Math.min(1, Math.max(0.3, 90 / layout.edges.length));
      for (const edge of layout.edges) {
        const a = bodies.get(edge.a);
        const b = bodies.get(edge.b);
        if (!a || !b) continue;
        const dim = Math.min(a.dim, b.dim);
        const hot =
          hovered === a ||
          hovered === b ||
          selectedRef.current === edge.a ||
          selectedRef.current === edge.b;
        const style =
          edge.type === "spoke"
            ? {
                color: pal.link,
                alpha: hot ? 0.45 : 0.14 * edgeQuiet,
                width: hot ? 1.4 : 1,
              }
            : edge.type === "goal"
              ? {
                  color: nodeColor(pal, a.node.isTask, a.node.status),
                  alpha: hot ? 0.95 : 0.5 * edgeQuiet,
                  width: hot ? 2.2 : 1.6,
                }
              : edge.type === "project"
                ? {
                    color: pal.link,
                    alpha: hot ? 0.68 : 0.24 * edgeQuiet,
                    width: hot ? 1.8 : 1.15,
                  }
                : edge.type === "wiki"
                  ? {
                      color: pal.link,
                      alpha: hot ? 0.9 : 0.35 * edgeQuiet,
                      width: hot ? 2 : 1.3,
                    }
                  : {
                      color: pal.ink2,
                      alpha: hot ? 0.8 : 0.28 * edgeQuiet,
                      width: 1,
                      dash: DASH_RELATED,
                    };
        const bow = ARRANGE_BY_KEY[arrangeRef.current].curve;
        let cxq: number | undefined;
        let cyq: number | undefined;
        if (bow > 0) {
          const mx = (a.sx + b.sx) / 2;
          const my = (a.sy + b.sy) / 2;
          if (arrangeRef.current === "arc") {
            const dAB = Math.hypot(b.sx - a.sx, b.sy - a.sy);
            cxq = mx;
            cyq = my - dAB * bow;
          } else {
            const f = bodies.get("center");
            if (f) {
              cxq = mx + (f.sx - mx) * bow;
              cyq = my + (f.sy - my) * bow;
            }
          }
        }
        drawEdge(ctx, {
          ax: a.sx,
          ay: a.sy,
          bx: b.sx,
          by: b.sy,
          ...style,
          alpha: style.alpha * dim,
          cx: cxq,
          cy: cyq,
        });
        if (!hovered && edge.why && mouse.inside) {
          const vx = b.ssx - a.ssx;
          const vy = b.ssy - a.ssy;
          const len2 = vx * vx + vy * vy || 1;
          const u = Math.max(
            0,
            Math.min(1, ((mouse.sx - a.ssx) * vx + (mouse.sy - a.ssy) * vy) / len2),
          );
          const px = a.ssx + vx * u;
          const py = a.ssy + vy * u;
          const d = Math.hypot(mouse.sx - px, mouse.sy - py);
          const key = `${edge.a}|${edge.b}|${edge.type}`;
          edgeDistances.set(key, {
            d,
            why: edge.why,
            x: (a.ssx + b.ssx) / 2,
            y: (a.ssy + b.ssy) / 2,
          });
          if (d < nearestD) {
            nearestD = d;
            nearestKey = key;
          }
        }
      }
      ctx.globalAlpha = 1;
      if (hovered || !mouse.inside) {
        heldChip = null;
      } else if (heldChip) {
        const still = edgeDistances.get(heldChip.key);
        if (!still || still.d > CHIP_EXIT) heldChip = null;
      }
      if (!heldChip && nearestKey && nearestD <= CHIP_ENTER) {
        const hit = edgeDistances.get(nearestKey);
        if (hit) heldChip = { key: nearestKey, why: hit.why };
      }
      const held = heldChip ? edgeDistances.get(heldChip.key) : null;
      const chip = held ? { x: held.x, y: held.y, why: heldChip!.why } : null;
      const cellPx = Math.max(1.5, CELL * scale);
      const captions: NodeCaption[] = [];
      for (const body of bodies.values()) {
        const node = body.node;
        const r = node.r + Math.round(body.hoverT * PHYS.hoverSwell);
        const alpha = Math.min(1, node.opacity + body.hoverT * 0.5) * body.dim;
        if (node.tier === "center") {
          const spec = AVATAR_FORMS[avatarRef.current] ?? AVATAR_FORMS[0]!;
          const kcell = cellPx * (r / node.r);
          if (spec.mark) {
            drawMark(ctx, {
              x: body.sx,
              y: body.sy,
              cell: kcell,
              color: pal.node,
              alpha,
            });
          } else {
            const fr = spec.r ?? 4;
            const fcell = Math.max(1, (13 / (2 * fr + 1)) * kcell);
            drawNode(ctx, {
              x: body.sx,
              y: body.sy,
              r: fr,
              cell: fcell,
              color: pal.node,
              alpha,
              phantom: spec.phantom
                ? {
                    radius: 6.5 * kcell,
                    dots: 10,
                    color: pal.ink2,
                    t,
                    cell: fcell,
                  }
                : null,
            });
          }
        } else {
          drawNode(ctx, {
            x: body.sx,
            y: body.sy,
            r,
            cell: cellPx,
            color: nodeColor(pal, node.isTask, node.status, Math.sin(body.phase) > 0),
            alpha,
            phantom:
              node.tier === "phantom"
                ? {
                    radius: (r + body.hoverT * PHANTOM_RING_SWELL) * cellPx,
                    dots: PHANTOM_DOTS,
                    color: pal.ink2,
                    t,
                  }
                : null,
          });
        }
        if (node.tier === "moon") {
          ctx.fillStyle = nodeColor(pal, node.isTask, node.status);
          ctx.globalAlpha = 0.5 * body.dim;
          const mr = (r + 2.4) * cellPx;
          for (let i = 0; i < 10; i++) {
            const a = (i / 10) * Math.PI * 2 + t * 0.12;
            ctx.fillRect(
              Math.round(body.sx + Math.cos(a) * mr - 1),
              Math.round(body.sy + Math.sin(a) * mr - 1),
              2,
              2,
            );
          }
          ctx.globalAlpha = alpha;
        }
        if (node.pinned) {
          ctx.strokeStyle = pal.ink2;
          ctx.globalAlpha = 0.55 * body.dim;
          const rr = (r + 2) * cellPx;
          ctx.lineWidth = 1;
          ctx.strokeRect(
            Math.round(body.sx - rr),
            Math.round(body.sy - rr),
            Math.round(rr * 2),
            Math.round(rr * 2),
          );
          ctx.globalAlpha = alpha;
        }
        const crowded = bodies.size > 80;
        const isSelected = selectedRef.current === node.id;
        const showLabel =
          isSelected ||
          body === hovered ||
          node.tier === "center" ||
          node.tier === "moon" ||
          (node.tier === "ring" && (!crowded || v.k >= 1.4)) ||
          v.k >= (crowded ? 3 : 2) ||
          body.hoverT > 0.4;
        if (showLabel) {
          const big = node.tier === "center" || node.tier === "ring" || node.tier === "moon";
          const labelY = body.sy + (node.tier === "center" ? 8 : r + 2.2) * cellPx + 10;
          const caption: NodeCaption = {
            x: body.sx,
            y: labelY,
            text: node.title,
            size: big ? 12 : 10,
            medium: true,
            color: big ? pal.ink : pal.ink2,
            alpha: Math.min(1, alpha + 0.2),
            maxChars: LABEL_MAX,
            priority:
              body === hovered
                ? 5
                : isSelected
                  ? 4
                  : node.tier === "center"
                    ? 3
                    : node.tier === "moon"
                      ? 2
                      : big
                        ? 1
                        : 0,
          };
          captions.push(caption);
        }
      }
      drawNodeCaptions(ctx, captions, cw, ch);
      ctx.globalAlpha = 1;
      {
        const core = bodies.get("center");
        const project = [...bodies.values()].find((body) => body.node.isFolder);
        const anchor = project ?? core;
        const want = emptyProjectRef.current && anchor ? 1 : 0;
        ghost.openT += (want - ghost.openT) * (stillRef.current ? 1 : 0.18);
        if (Math.abs(want - ghost.openT) > 0.01) bodiesLive = true;
        else ghost.openT = want;
        ghost.live = ghost.openT > 0.05;
        if (ghost.live && anchor) {
          const cellG = Math.max(1.5, CELL * scale);
          const gx = anchor.sx + bobX(t, ghost.phase, 1.6);
          const gyTarget =
            Math.max(insetRef.current.top + 56, anchor.sy - 150) + bobY(t, ghost.phase, 1.6);
          ghost.sx = gx;
          ghost.sy = anchor.sy + (gyTarget - anchor.sy) * ghost.openT;
          drawEdge(ctx, {
            ax: anchor.sx,
            ay: anchor.sy,
            bx: ghost.sx,
            by: ghost.sy,
            color: pal.ink2,
            alpha: 0.5 * ghost.openT,
            width: 1,
            dash: DASH_RELATED,
          });
          drawNode(ctx, {
            x: ghost.sx,
            y: ghost.sy,
            r: 4,
            cell: cellG,
            color: pal.node,
            alpha: ghost.openT,
            phantom: {
              radius: 4 * cellG,
              dots: PHANTOM_DOTS,
              color: pal.ink2,
              t,
            },
          });
          drawLabel(ctx, {
            x: ghost.sx,
            y: ghost.sy + 6.2 * cellG + 10,
            text: ghostLabelRef.current,
            size: 12,
            medium: true,
            color: pal.ink,
            alpha: ghost.openT,
          });
        } else {
          ghost.sx = -9999;
          ghost.sy = -9999;
        }
      }
      const selected = selectedRef.current ? bodies.get(selectedRef.current) : null;
      if (selected) {
        const rr = (selected.node.r + 3) * cellPx;
        ctx.fillStyle = pal.ink;
        ctx.globalAlpha = 0.6 + Math.sin(t * PHYS.selectionBreath) * 0.25;
        for (let i = 0; i < SELECTION_DOTS; i++) {
          const a = (i / SELECTION_DOTS) * Math.PI * 2;
          ctx.fillRect(
            Math.round(selected.sx + Math.cos(a) * rr - 1),
            Math.round(selected.sy + Math.sin(a) * rr - 1),
            2,
            2,
          );
        }
        ctx.globalAlpha = 1;
        positionPanel();
      }
      if (chip && !hovered) {
        ctx.font = canvasTypeFont(11);
        const maxW = cw * 0.7;
        let text = chip.why;
        while (ctx.measureText(text).width > maxW && text.length > 4) text = text.slice(0, -2);
        if (text !== chip.why) text += "…";
        const w = ctx.measureText(text).width + 16;
        const chipInset = insetRef.current;
        let x = Math.min(
          Math.max(chip.x - w / 2, chipInset.left + 6),
          cw - (chipInset.right ?? 0) - w - 6,
        );
        let y = Math.min(Math.max(chip.y - 30, chipInset.top + 6), ch - (chipInset.bottom ?? 0) - 28);
        const chipBand = chipInset.band;
        if (chipBand?.axis === "x" && x < chipBand.b + 6 && x + w > chipBand.a - 6)
          x = chip.x < (chipBand.a + chipBand.b) / 2 ? chipBand.a - 6 - w : chipBand.b + 6;
        else if (chipBand?.axis === "y" && y < chipBand.b + 6 && y + 22 > chipBand.a - 6)
          y = chip.y < (chipBand.a + chipBand.b) / 2 ? chipBand.a - 6 - 22 : chipBand.b + 6;
        ctx.fillStyle = pal.surface;
        ctx.fillRect(x, y, w, 22);
        ctx.strokeStyle = pal.edge;
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, y + 0.5, w - 1, 21);
        ctx.fillStyle = pal.ink;
        ctx.textAlign = "left";
        ctx.fillText(text, x + 8, y + 15);
      }
    };
    const syncCover = () => {
      cancelAnimationFrame(raf);
      lastFrameAt = lastPaintAt = 0;
      if (!workspaceCovered()) raf = requestAnimationFrame(frame);
    };
    const stopObservingCover = observeWorkspaceCover(syncCover);
    syncCover();
    return () => {
      stopObservingCover();
      running = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      themeWatch.disconnect();
      canvas.removeEventListener("touchend", consumeMapTap);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerCancel);
      canvas.removeEventListener("pointerleave", onPointerLeave);
      canvas.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [variant]);
  const zoomBy = (factor: number) => {
    const v = viewRef.current;
    viewTarget.current = {
      x: v.x,
      y: v.y,
      k: Math.min(PHYS.zoom.max, Math.max(PHYS.zoom.min, v.k * factor)),
    };
  };
  const flownRef = useRef<string | null>(null);
  useEffect(() => {
    const focusId = handoffFocusId ?? activeId;
    if (!focusId) {
      flownRef.current = null;
      return;
    }
    if (flownRef.current === focusId) return;
    if (!bodiesRef.current.has(focusId)) return;
    flownRef.current = focusId;
    selectByIdRef.current?.(focusId);
  }, [activeId, notes, built, handoffFocusId]);
  const spotlightControl = () => (
    <MindSpotlight
      notes={spotlightNotes}
      open={spotPal !== null}
      initial={spotPal ?? ""}
      onOpen={() => {
        setPaneScopeOpen(false);
        setSpotPal((value) => value ?? "");
      }}
      onQuery={setSpot}
      onPick={(id) => {
        if (deepField) dfApiRef.current?.select(id);
        else selectByIdRef.current?.(id);
      }}
      onClose={() => {
        setSpotPal(null);
        setSpot("");
      }}
    />
  );
  const CTRL = `pointer-events-auto h-7 min-w-7 items-center justify-center bg-surface ${BTN.secondary}`;
  const toggleChrome = () => {
    const nextHidden = !chromeHidden;
    if (nextHidden) {
      setSpotPal(null);
      setSpot("");
      setFocusOpen(false);
      setFilterOpen(false);
      setSortOpen(false);
      setArrangeOpen(false);
      setNewOpen(false);
    }
    setChromeHidden(nextHidden);
    window.dispatchEvent(new CustomEvent(EV.mindUi, { detail: nextHidden }));
  };
  const uiToggleBtn = (
    <button
      type="button"
      data-space-ui-toggle
      aria-pressed={chromeHidden}
      onClick={toggleChrome}
      title={chromeHidden ? tm("showUi") : tm("hideUi")}
      aria-label={chromeHidden ? tm("showUi") : tm("hideUi")}
      className={`${CTRL} inline-flex px-1.5`}
    >
      <PixelIcon name={chromeHidden ? "close" : "eyeInvisible"} size={13} />
    </button>
  );
  const statsLine = [
    tm("statNodes", { n: counts.nodes }),
    tm("statLinks", { n: counts.links }),
    tm("relatedByText"),
    ...(pinned > 0 ? [tm("statPinned", { n: pinned })] : []),
    ...(goals > 0 ? [goals === 1 ? tm("statGoalOne") : tm("statGoals", { n: goals })] : []),
  ].join(" · ");
  const deepFieldFace = hydrated && deepField && !dfClosing;
  useLayoutEffect(() => {
    if (mini) return;
    const map = floorMapToolsRef.current;
    const field = floorFieldToolsRef.current;
    if (!map || !field) return;
    const measure = () => {
      const active = deepFieldFace ? field : map;
      const next = Math.ceil(active.getBoundingClientRect().width);
      if (next > 0) {
        setFloorToolsWidth((current) => (current === next ? current : next));
      }
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(map);
    observer.observe(field);
    return () => observer.disconnect();
  }, [deepFieldFace, mini, variant]);
  const arrangeBtn = (compact = false) => (
    <button
      ref={arrangeBtnRef}
      type="button"
      data-arrange={variant === "pane" || !deepFieldFace ? "" : undefined}
      data-arrange-now={hydrated ? arrange : undefined}
      onClick={() => {
        setFocusOpen(false);
        setFilterOpen(false);
        setSortOpen(false);
        const rect = arrangeBtnRef.current?.getBoundingClientRect();
        if (rect) {
          setArrangeAnchor({
            left: rect.left,
            right: rect.right,
            top: rect.top,
            bottom: rect.bottom,
          });
        }
        setArrangeOpen((open) => !open);
      }}
      title={tm("arrangePick")}
      aria-label={tm("arrangePick")}
      aria-expanded={arrangeOpen}
      className={`${CTRL} inline-flex ${compact ? "px-1.5" : "max-w-[8rem] gap-1.5 px-2 text-xs"} aria-expanded:bg-spot`}
    >
      <span className="shrink-0 text-ink-2">
        <PixelIcon name="arrange" size={12} />
      </span>
      <span className={compact ? "sr-only" : "truncate"}>{hydrated ? lensName(arrange) : "…"}</span>
    </button>
  );
  const scopeName = (scope: FocusScope | null) =>
    !scope ? tm("focusExpanded") : scope.kind === "loose" ? tm("focusLoose") : scope.folder;
  const expandedFace = hydrated && focusMode === "expanded";
  const focusBtn = (
    <button
      ref={focusBtnRef}
      type="button"
      data-focus-pick
      data-focus-mode={hydrated ? focusMode : undefined}
      data-focus-scope={
        hydrated && focusMode === "focus" && liveScope
          ? liveScope.kind === "loose"
            ? "loose"
            : liveScope.folder
          : undefined
      }
      onClick={() => {
        setArrangeOpen(false);
        setFilterOpen(false);
        setSortOpen(false);
        setNewOpen(false);
        const rect = focusBtnRef.current?.getBoundingClientRect();
        if (rect)
          setFocusAnchor({
            left: rect.left,
            right: rect.right,
            top: rect.top,
            bottom: rect.bottom,
          });
        setFocusOpen((v) => !v);
      }}
      title={tm("focusPick")}
      aria-label={tm("focusPick")}
      aria-expanded={focusOpen}
      className={`${TAB_CONTROL.segment} pointer-events-auto max-w-[9rem] aria-expanded:bg-spot`}
    >
      <span className="shrink-0 text-ink-2">
        <PixelIcon name="project" size={12} />
      </span>
      <span className="truncate">
        {hydrated ? scopeName(focusMode === "expanded" ? null : liveScope) : "…"}
      </span>
    </button>
  );
  const paneScopeBtn = (
    <button
      ref={paneScopeBtnRef}
      type="button"
      data-pane-scope
      data-pane-scope-now={paneScopeMode}
      onClick={() => {
        setSpotPal(null);
        setSpot("");
        setArrangeOpen(false);
        const rect = paneScopeBtnRef.current?.getBoundingClientRect();
        if (rect) setPaneScopeAnchor(rect);
        setPaneScopeOpen((open) => !open);
      }}
      title={tm("paneScopePick")}
      aria-label={tm("paneScopePick")}
      aria-expanded={paneScopeOpen}
      className={`${CTRL} inline-flex max-w-[9rem] items-center gap-1.5 px-2 text-xs aria-expanded:bg-spot`}
    >
      <span className="shrink-0 text-ink-2">
        <PixelIcon name="project" size={12} />
      </span>
      <span className="truncate">
        {paneScopeMode === "same" ? tm("paneScopeSame") : tm("focusExpanded")}
      </span>
    </button>
  );
  const filterName = (filter: MindFilter) =>
    filter === "notes"
      ? tm("filterNotes")
      : filter === "tasks"
        ? tm("filterTasks")
        : filter === "goals"
          ? tm("filterGoals")
          : tm("filterAll");
  const sortName = (sort: MindSort) =>
    sort === "priority"
      ? tm("sortPriority")
      : sort === "due"
        ? tm("sortDue")
        : sort === "goal"
          ? tm("sortGoal")
          : sort === "urgency"
            ? tm("sortUrgency")
            : tm("sortNatural");
  const sortHint = (sort: MindSort) =>
    sort === "priority"
      ? tm("sortPriorityHint")
      : sort === "due"
        ? tm("sortDueHint")
        : sort === "goal"
          ? tm("sortGoalHint")
          : sort === "urgency"
            ? tm("sortUrgencyHint")
            : null;
  const filterFace = hydrated ? nodeFilter : "all";
  const sortFace = hydrated ? nodeSort : "natural";
  const filterBtn = (
    <button
      ref={filterBtnRef}
      type="button"
      data-mind-filter
      data-mind-filter-now={hydrated ? nodeFilter : undefined}
      onClick={() => {
        setFocusOpen(false);
        setSortOpen(false);
        setArrangeOpen(false);
        setNewOpen(false);
        const rect = filterBtnRef.current?.getBoundingClientRect();
        if (rect) setFilterAnchor(rect);
        setFilterOpen((open) => !open);
      }}
      title={`${tm("filterPick")}: ${filterName(filterFace)}`}
      aria-label={`${tm("filterPick")}: ${filterName(filterFace)}`}
      aria-expanded={filterOpen}
      className={`${TAB_CONTROL.segment} pointer-events-auto max-w-[7rem] aria-expanded:bg-spot`}
    >
      <span className="shrink-0 text-ink-2">
        <PixelIcon name="filter" size={12} />
      </span>
      <span className="truncate max-md:hidden">{hydrated ? filterName(nodeFilter) : "…"}</span>
    </button>
  );
  const sortBtn = (
    <button
      ref={sortBtnRef}
      type="button"
      data-mind-sort
      data-mind-sort-now={hydrated ? nodeSort : undefined}
      onClick={() => {
        setFocusOpen(false);
        setFilterOpen(false);
        setArrangeOpen(false);
        setNewOpen(false);
        const rect = sortBtnRef.current?.getBoundingClientRect();
        if (rect) setSortAnchor(rect);
        setSortOpen((open) => !open);
      }}
      title={`${tm("sortPick")}: ${sortName(sortFace)}`}
      aria-label={`${tm("sortPick")}: ${sortName(sortFace)}`}
      aria-expanded={sortOpen}
      className={`${TAB_CONTROL.segment} pointer-events-auto max-w-[8rem] aria-expanded:bg-spot`}
    >
      <span className="shrink-0 text-ink-2">
        <PixelIcon name="sort" size={12} />
      </span>
      <span className="truncate max-md:hidden">{hydrated ? sortName(nodeSort) : "…"}</span>
    </button>
  );
  const startHere = (project: string | null) => {
    startDraft(project);
    router.push("/write");
  };
  const focusProject = focusMode === "focus" && liveScope?.kind === "project" ? liveScope.folder : null;
  useCreationProject(focusProject, variant === "tab");
  const openNewMenu = () => {
    setFocusOpen(false);
    setFilterOpen(false);
    setSortOpen(false);
    setArrangeOpen(false);
    const door = newChatRef.current;
    setNewChatInMenu(!door || getComputedStyle(door).display === "none");
    const rect = newBtnRef.current?.getBoundingClientRect();
    if (rect) {
      setNewAnchor({
        left: rect.left,
        right: rect.right,
        top: rect.top,
        bottom: rect.bottom,
      });
    }
    setNewOpen((open) => !open);
  };
  const startTaskHere = () => {
    setNewOpen(false);
    window.dispatchEvent(
      new CustomEvent(EV.quickTask, {
        detail: { folder: focusProject },
      }),
    );
  };
  const startGoalHere = () => {
    setNewOpen(false);
    window.dispatchEvent(
      new CustomEvent(EV.quickGoal, {
        detail: { folder: focusProject },
      }),
    );
  };
  startHereRef.current = () => startHere(focusProject);
  emptyProjectRef.current =
    variant === "tab" && !mini && built > 0 && focusProject !== null && scopeNotes.length === 0;
  const onProjectBorn = (clean: string) => {
    setProjectBirthOpen(false);
    setFocusMode("focus");
    setFocusScope({ kind: "project", folder: projectRoot(clean) });
  };
  const zoomInBtn = (cls = "inline-flex") => (
    <button
      type="button"
      onClick={() => (deepField ? dfApiRef.current?.zoom(PHYS.zoom.button) : zoomBy(PHYS.zoom.button))}
      className={`${CTRL} px-1.5 ${cls}`}
      title={tm("zoomIn")}
      aria-label={tm("zoomIn")}
    >
      <PixelIcon name="zoomIn" size={14} />
    </button>
  );
  const zoomOutBtn = (cls = "inline-flex") => (
    <button
      type="button"
      onClick={() =>
        deepField ? dfApiRef.current?.zoom(1 / PHYS.zoom.button) : zoomBy(1 / PHYS.zoom.button)
      }
      className={`${CTRL} px-1.5 ${cls}`}
      title={tm("zoomOut")}
      aria-label={tm("zoomOut")}
    >
      <PixelIcon name="zoomOut" size={14} />
    </button>
  );
  const resetBtn = (
    <button
      type="button"
      data-map-reset
      onClick={() => {
        if (deepField) {
          dfApiRef.current?.reset();
          return;
        }
        viewTarget.current = {
          ...ARRANGE_CENTER[arrange],
          k: ARRANGE_ZOOM[arrange],
        };
      }}
      className={`${CTRL} inline-flex px-2 text-xs`}
    >
      {tm("resetView")}
    </button>
  );
  const viewSwitch = (className: string, segmented = false, labelled = false) => (
    <span data-space-view-switch role="group" aria-label={tm("title")} className={className}>
      <button
        type="button"
        data-mind-view="map"
        title={tm("viewMindspace")}
        aria-label={tm("viewMindspace")}
        aria-pressed={hydrated ? !deepField || dfClosing : undefined}
        onClick={() => chooseDeepField(false)}
        className={`inline-flex h-7 min-w-7 items-center justify-center rounded-corner-sm ${labelled ? "gap-1 px-2" : "px-1.5"} ${BTN.pill(hydrated && (!deepField || dfClosing))}`}
      >
        <PixelIcon name="mind" size={13} />
        {labelled ? <span className="text-xs">{tm("viewMapShort")}</span> : null}
      </button>
      {segmented && (
        <span aria-hidden="true" data-space-segment-separator className={DRAWER_CONTROL.separator} />
      )}
      <button
        type="button"
        data-mind-view="field"
        title={tm("viewCosmicCloud")}
        aria-label={tm("viewCosmicCloud")}
        aria-pressed={hydrated ? deepField && !dfClosing : undefined}
        onClick={() => chooseDeepField(true)}
        className={`inline-flex h-7 min-w-7 items-center justify-center rounded-corner-sm ${labelled ? "gap-1 px-2" : "px-1.5"} ${BTN.pill(hydrated && deepField && !dfClosing)}`}
      >
        <PixelIcon name="cloud" size={13} />
        {labelled ? <span className="text-xs">{tm("viewSpatialShort")}</span> : null}
      </button>
    </span>
  );
  const projectionTools = (compact: boolean) => (
    <span
      data-space-context-slot
      data-space-context={deepFieldFace ? "field" : "map"}
      className={`relative block h-7 shrink-0 overflow-hidden transition-[width] duration-roll ease-out motion-reduce:transition-none ${floorToolsWidth === null ? "w-auto" : ""}`}
      style={floorToolsWidth === null ? undefined : { width: `${floorToolsWidth}px` }}
    >
      <span
        ref={floorFieldToolsRef}
        data-space-toolbar-face="field"
        data-space-control-group={deepFieldFace ? "field" : undefined}
        inert={!deepFieldFace}
        aria-hidden={!deepFieldFace}
        className={`absolute left-0 top-0 flex h-7 w-max shrink-0 items-center gap-1 transition-[transform,opacity] duration-roll ease-out motion-reduce:transition-none ${deepFieldFace ? "opacity-100" : "opacity-0"}`}
        style={{
          transform: deepFieldFace ? "translateY(0)" : "translateY(100%)",
        }}
      >
        <PersistedIconToggle
          marker="data-deepfield-spin"
          present={deepFieldFace}
          hydrated={hydrated}
          active={dfSpin}
          onClick={toggleDfSpin}
          label={tm("deepFieldSpin")}
          icon="spin"
        />
        {!compact && (
          <PersistedIconToggle
            marker="data-deepfield-plate"
            present={deepFieldFace}
            hydrated={hydrated}
            active={dfPlate}
            onClick={toggleDfPlate}
            label={tm("deepFieldPlate")}
            icon="plate"
          />
        )}
        <PersistedIconToggle
          marker="data-deepfield-outlines"
          present={deepFieldFace}
          hydrated={hydrated}
          active={dfOutlines}
          onClick={toggleDfOutlines}
          label={tm("deepFieldOutlines")}
          icon="project"
        />
        <PersistedIconToggle
          marker="data-deepfield-connectors"
          present={deepFieldFace}
          hydrated={hydrated}
          active={dfLineConnectors}
          onClick={toggleDfLineConnectors}
          label={tm("deepFieldLineConnectors")}
          icon="link"
        />
      </span>
      <span
        ref={floorMapToolsRef}
        data-space-toolbar-face="map"
        inert={deepFieldFace}
        aria-hidden={deepFieldFace}
        className={`${floorToolsWidth === null ? "relative" : "absolute left-0 top-0"} flex h-7 w-max shrink-0 items-center transition-[transform,opacity] duration-roll ease-out motion-reduce:transition-none ${deepFieldFace ? "opacity-0" : "opacity-100"}`}
        style={{
          transform: deepFieldFace ? "translateY(-100%)" : "translateY(0)",
        }}
      >
        <span
          data-space-control-group={deepFieldFace ? undefined : "view"}
          className="flex shrink-0 items-center gap-1"
        >
          {arrangeBtn(compact)}
        </span>
      </span>
    </span>
  );
  return (
    <div
      data-mindspace={variant}
      data-mind-ready={variant === "tab" && hydrated && built > 0 ? true : undefined}
      className="relative h-full w-full"
      style={{
        backgroundColor: "var(--bg)",
        backgroundImage: "radial-gradient(var(--dot-grid) 1px, transparent 1px)",
        backgroundSize: "22px 22px",
      }}
    >
      <canvas
        ref={canvasRef}
        className={`h-full w-full touch-none${hydrated && deepField && fieldArrived ? " invisible" : ""}`}
      />

      {!mini && variant === "pane" && (
        <>
          <div
            data-space-pane-top
            className="pointer-events-none absolute left-3 right-3 top-3 z-[4] flex min-w-0 items-start gap-2"
          >
            <div
              data-space-top-controls
              className={`${DRAWER_CONTROL.group} pointer-events-auto min-w-0 [&_[data-mind-spotlight-control]]:rounded-none`}
            >
              {paneScopeBtn}
              <span aria-hidden="true" className={DRAWER_CONTROL.separator} />
              {spotlightControl()}
            </div>
            <div
              data-space-mode-controls
              className="pointer-events-auto ml-auto flex shrink-0 items-stretch gap-2"
            >
              {viewSwitch(`${DRAWER_CONTROL.group} shrink-0`, true)}
              {onFull && (
                <button
                  type="button"
                  onClick={() => {
                    const scopeKey =
                      paneScopeMode === "all" || !paneScope
                        ? "all"
                        : paneScope.kind === "loose"
                          ? "loose"
                          : `project:${paneScope.folder}`;
                    try {
                      sessionStorage.removeItem("om-mind-handoff");
                      if (activeId) {
                        sessionStorage.setItem("om-mind-handoff-scope", scopeKey);
                        sessionStorage.setItem("om-mind-handoff", activeId);
                      }
                    } catch {}
                    onFull();
                  }}
                  className={`${DRAWER_CONTROL.standalone} px-1.5`}
                  title={tm("fullScreen")}
                  aria-label={tm("fullScreen")}
                >
                  <PixelIcon name="gps" size={14} />
                </button>
              )}
            </div>
          </div>

          <div
            data-space-pane-floor
            className="pointer-events-none absolute bottom-3 left-1/2 z-[4] flex w-max max-w-[calc(100%-1.5rem)] -translate-x-1/2 flex-col items-center gap-1"
          >
            {!deepFieldFace && (
              <p data-space-instructions className="max-w-full truncate px-1 text-2xs text-ink-2">
                <span className="hidden md:inline">{tm("canvasHint")}</span>
                <span className="md:hidden">{tm("canvasHintTouch")}</span>
              </p>
            )}
            <div
              data-space-controls
              className={`${DRAWER_CONTROL.group} pointer-events-auto w-max max-w-full`}
            >
              {projectionTools(true)}
              <span aria-hidden="true" className={DRAWER_CONTROL.separator} />
              <span className="flex shrink-0 items-stretch">
                {zoomInBtn()}
                {zoomOutBtn()}
                {resetBtn}
              </span>
              {onCollapse && (
                <button
                  type="button"
                  data-collapse-mind
                  onClick={onCollapse}
                  aria-label={tm("hideMind")}
                  className={`${CTRL} inline-flex px-1.5`}
                  title={tm("hideMind")}
                >
                  ›
                </button>
              )}
            </div>
          </div>
        </>
      )}

      {variant === "tab" && !mini && (
        <div
          data-space-header-row
          className="pointer-events-none absolute right-0 z-[4]"
          style={{
            left: `var(--mind-inset-left, ${inset.left}px)`,
            right: `var(--mind-inset-right, ${inset.right ?? 0}px)`,
            top: `var(--mind-inset-top, ${inset.top}px)`,
          }}
        >
          <div
            data-tab-head
            className="relative mx-auto flex w-full max-w-4xl flex-wrap items-center gap-x-3 gap-y-1 px-6 pb-3 pt-5"
          >
            <div
              data-tab-heading
              className={`${TAB_HEADING.group} transition-opacity duration-200 ease-out motion-reduce:transition-none ${chromeHidden ? "opacity-0" : "opacity-100"}`}
            >
              <div data-space-title aria-hidden="true" className="font-display text-2xl font-bold">
                {tm("title")}
              </div>
            </div>
            <span data-space-header-spacer className="flex-1" />

            <div
              data-space-create-cluster
              inert={chromeHidden}
              aria-hidden={chromeHidden}
              className={`pointer-events-auto ml-auto flex max-w-full shrink-0 flex-wrap items-center justify-end gap-1.5 transition-opacity duration-200 ease-out motion-reduce:transition-none ${chromeHidden ? "opacity-0" : "opacity-100"}`}
            >
              <CompactActions />
              <span data-mind-create className="flex shrink-0 items-center gap-1.5">
                {chatOn && !compactLayout && (
                  <Button
                    ref={newChatRef}
                    size="large"
                    variant="secondary"
                    icon="chat"
                    data-space-new-chat
                    onClick={() => {
                      setNewOpen(false);
                      router.push("/chat");
                    }}
                  >
                    <span className={TAB_CONTROL.floorYieldLabel}>{tm("createChat")}</span>
                  </Button>
                )}
                <Button
                  ref={newBtnRef}
                  size="large"
                  variant="primary"
                  icon="write"
                  trailingIcon="chevronDown"
                  data-space-new
                  aria-haspopup="menu"
                  aria-expanded={newOpen}
                  onClick={openNewMenu}
                  className="aria-expanded:bg-spot aria-expanded:text-ink"
                >
                  <span>{tm("createNew")}</span>
                </Button>
              </span>
            </div>
            <div data-tab-secondary-row="mind" className={TAB_CONTROL.secondaryRow}>
              <div
                data-space-top-cluster
                inert={chromeHidden}
                aria-hidden={chromeHidden}
                className={`${TAB_CONTROL.contextLeft} pointer-events-auto min-w-0 transition-opacity duration-200 ease-out motion-reduce:transition-none ${chromeHidden ? "opacity-0" : "opacity-100"}`}
              >
                <TabControlGroup
                  data-space-top-controls
                  className="pointer-events-auto w-max max-w-full transition-[width] duration-200 ease-out motion-reduce:transition-none"
                >
                  {focusBtn}
                  {filterBtn}
                  {sortBtn}
                  <span
                    aria-hidden="true"
                    data-space-top-separator
                    className={TAB_CONTROL.groupSeparator}
                  />
                  {spotlightControl()}
                </TabControlGroup>
              </div>
              <div
                data-space-mode-controls
                inert={chromeHidden}
                aria-hidden={chromeHidden}
                className={`${TAB_CONTROL.displayRight} pointer-events-auto h-9 w-max items-center rounded-corner border border-line-strong bg-surface p-[3px] transition-opacity duration-200 ease-out motion-reduce:transition-none [&_button]:rounded-corner-sm [&_button]:border-transparent ${chromeHidden ? "opacity-0" : "opacity-100"}`}
              >
                {viewSwitch("flex shrink-0 items-center gap-0.5", false, true)}
              </div>
            </div>
          </div>
        </div>
      )}

      {variant === "tab" && !mini && (
        <div
          data-space-floor
          className="pointer-events-none absolute z-[4] flex w-max -translate-x-1/2 flex-col items-center gap-1"
        >
          <div
            data-space-meta
            aria-hidden={chromeHidden}
            className={`flex max-w-full flex-col items-center gap-0.5 px-1 text-2xs text-ink-2 transition-opacity duration-200 ease-out motion-reduce:transition-none md:flex-row md:gap-2 ${chromeHidden ? "opacity-0" : "opacity-100"}`}
          >
            {!deepFieldFace && (
              <span data-space-instructions className="shrink-0 whitespace-nowrap">
                <span className="hidden md:inline">{tm("canvasHint")}</span>
                <span className="md:hidden">{tm("canvasHintTouch")}</span>
              </span>
            )}
            {!deepFieldFace && (
              <span aria-hidden="true" className="hidden h-3 shrink-0 border-l border-line md:block" />
            )}
            <span
              data-space-stats
              data-space-source="text"
              className="max-w-full truncate whitespace-nowrap"
            >
              {statsLine}
            </span>
          </div>
          <div
            data-space-controls
            className="pointer-events-auto flex w-max max-w-full items-center overflow-x-auto rounded-corner border border-line-strong bg-surface p-1 scrollbar-hidden [&_button]:rounded-corner-sm [&_button]:border-transparent"
          >
            <span
              data-space-ui-tools
              inert={chromeHidden}
              aria-hidden={chromeHidden}
              className={`grid origin-right transition-[grid-template-columns,opacity,transform] duration-200 ease-out motion-reduce:transition-none ${
                chromeHidden
                  ? "grid-cols-[0fr] -translate-x-1 scale-x-95 opacity-0"
                  : "grid-cols-[1fr] translate-x-0 scale-x-100 opacity-100"
              }`}
            >
              <span className="flex min-w-0 items-center overflow-hidden">
                {projectionTools(false)}
                <span
                  aria-hidden="true"
                  data-space-control-separator
                  className="mx-0.5 h-4 shrink-0 border-l border-line sm:mx-1"
                />
                <span data-space-control-group="camera" className="flex shrink-0 items-center gap-1">
                  {zoomInBtn("hidden md:inline-flex")}
                  {zoomOutBtn("hidden md:inline-flex")}
                  {resetBtn}
                </span>
                <span
                  aria-hidden="true"
                  data-space-control-separator
                  className="mx-0.5 h-4 shrink-0 border-l border-line sm:mx-1"
                />
              </span>
            </span>
            <span data-space-control-group="ui" className="flex shrink-0 items-center gap-1">
              {uiToggleBtn}
            </span>
          </div>
        </div>
      )}

      {!mini && hydrated && deepField && (
        <DeepField
          closing={dfClosing}
          animateEntry={!fieldArrived}
          spin={dfSpin}
          plate={dfPlate}
          outlines={dfOutlines}
          lineConnectors={dfLineConnectors}
          spotlightMatches={spotlightMatches}
          scope={variant === "pane" ? paneScope : focusMode === "expanded" ? null : liveScope}
          travelRevision={variant === "tab" ? fieldTravelRevision : undefined}
          filter={variant === "pane" ? "all" : nodeFilter}
          sort={nodeSort}
          onClose={toggleDeepField}
          onOpen={variant === "tab" ? onOpen : undefined}
          onPreview={onPreview}
          drawerEditing={drawerEditing}
          drawerNoteId={drawerNoteId}
          drawerCovers={drawerCovers}
          editorNoteId={variant === "pane" ? editorNoteId : undefined}
          followActive={variant === "pane" || Boolean(handoffFocusId)}
          compact={variant === "pane"}
          api={dfApiRef}
          inset={inset}
        />
      )}

      {newOpen && newAnchor && (
        <Popout
          anchor={newAnchor}
          align="right"
          side="bottom"
          width="w-48"
          onClose={() => setNewOpen(false)}
          hook={{ "data-space-new-menu": "" }}
        >
          <div className={MENU.group}>
            {chatOn && !compactLayout && newChatInMenu && (
              <>
                <button
                  type="button"
                  data-space-new-chat-row
                  onClick={() => {
                    setNewOpen(false);
                    router.push("/chat");
                  }}
                  className={`${BTN.actionRow} flex items-center gap-2 text-xs text-ink`}
                >
                  <PixelIcon name="chat" size={12} />
                  <span className="min-w-0 flex-1 truncate">{tm("createChat")}</span>
                </button>
                <div aria-hidden data-space-new-separator="chat" className={MENU.separator} />
              </>
            )}
            <button
              type="button"
              data-space-new-note
              onClick={() => {
                setNewOpen(false);
                startHere(focusProject);
              }}
              className={`${BTN.actionRow} flex items-center gap-2 text-xs text-ink`}
            >
              <PixelIcon name="file" size={12} />
              <span className="min-w-0 flex-1 truncate">
                {focusProject ? tm("createNoteIn", { project: focusProject }) : tm("createNote")}
              </span>
            </button>
            <button
              type="button"
              data-space-new-task
              onClick={startTaskHere}
              className={`${BTN.actionRow} flex items-center gap-2 text-xs text-ink`}
            >
              <PixelIcon name="task" size={12} />
              <span className="min-w-0 flex-1 truncate">{tm("createTask")}</span>
            </button>
            <button
              type="button"
              data-space-new-goal
              onClick={startGoalHere}
              className={`${BTN.actionRow} flex items-center gap-2 text-xs text-ink`}
            >
              <PixelIcon name="goal" size={12} />
              <span className="min-w-0 flex-1 truncate">{tm("createGoal")}</span>
            </button>
            <div aria-hidden data-space-new-separator="project" className={MENU.separator} />
            <button
              type="button"
              data-space-new-project
              onClick={() => {
                setNewOpen(false);
                setProjectBirthOpen(true);
              }}
              className={`${BTN.actionRow} flex items-center gap-2 text-xs text-ink`}
            >
              <PixelIcon name="project" size={12} />
              <span className="min-w-0 flex-1 truncate">{tm("createProject")}</span>
            </button>
            <div aria-hidden data-space-new-separator="import" className={MENU.separator} />
            <button
              type="button"
              data-space-new-import
              onClick={() => {
                setNewOpen(false);
                router.push("/settings/import");
              }}
              className={`${BTN.actionRow} flex items-center gap-2 text-xs text-ink`}
            >
              <PixelIcon name="download" size={12} />
              <span className="min-w-0 flex-1 truncate">{tm("createImport")}</span>
            </button>
          </div>
        </Popout>
      )}

      {projectBirthOpen && (
        <ProjectBirth onBorn={onProjectBorn} onCancel={() => setProjectBirthOpen(false)} />
      )}

      {focusOpen && focusAnchor && (
        <ScopePopout
          anchor={focusAnchor}
          expanded={expandedFace}
          scope={liveScope}
          choices={choices}
          surface="mind"
          onExpanded={() => {
            setFocusMode("expanded");
            setFocusOpen(false);
          }}
          onPick={(scope) => {
            if (focusMode === "expanded" || handoffFocusId) setFocusMode("focus");
            setFocusScope(scope);
            setFocusOpen(false);
          }}
          onClose={() => setFocusOpen(false)}
        />
      )}

      {variant === "pane" && paneScopeOpen && paneScopeAnchor && (
        <Popout
          anchor={paneScopeAnchor}
          align="left"
          side="bottom"
          width="w-44"
          onClose={() => setPaneScopeOpen(false)}
          hook={{ "data-pane-scope-panel": "" }}
        >
          <div className={MENU.group}>
            {(["same", "all"] as const).map((mode) => {
              const on = paneScopeMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  data-pane-scope-choice={mode}
                  aria-pressed={on}
                  onClick={() => {
                    setPaneScopeMode(mode);
                    setPaneScopeOpen(false);
                    flownRef.current = null;
                    viewTarget.current = {
                      ...ARRANGE_CENTER[arrangeRef.current],
                      k: ARRANGE_ZOOM[arrangeRef.current],
                    };
                  }}
                  className={`${BTN.actionRow} flex items-center gap-2 ${on ? "bg-spot text-ink" : "text-ink-2 hover:text-ink"}`}
                >
                  <span className="min-w-0 flex-1 truncate text-left">
                    {mode === "same" ? tm("paneScopeSame") : tm("focusExpanded")}
                  </span>
                </button>
              );
            })}
          </div>
        </Popout>
      )}

      {filterOpen && filterAnchor && (
        <MaterialFilterPopout
          anchor={filterAnchor}
          value={nodeFilter}
          options={MIND_FILTERS}
          surface="mind"
          onPick={(option) => {
            if (nodeFilter !== option) setNodeFilter(option);
            setFilterOpen(false);
          }}
          onClose={() => setFilterOpen(false)}
        />
      )}

      {sortOpen && sortAnchor && (
        <Popout
          anchor={sortAnchor}
          align="left"
          side="bottom"
          width="w-56"
          onClose={() => setSortOpen(false)}
          hook={{ "data-mind-sort-panel": "" }}
        >
          <div className={MENU.group}>
            {MIND_SORTS.map((option) => {
              const on = nodeSort === option;
              return (
                <button
                  key={option}
                  type="button"
                  data-mind-sort-choice={option}
                  aria-pressed={on}
                  onClick={() => {
                    if (!on) setNodeSort(option);
                    setSortOpen(false);
                  }}
                  className={`${BTN.actionRow} flex items-center gap-2 text-xs ${on ? "bg-spot text-ink" : "text-ink-2 hover:text-ink"}`}
                >
                  <span className="min-w-0 flex-1 truncate">{sortName(option)}</span>
                  {sortHint(option) && (
                    <span className="shrink-0 text-3xs text-ink-2">{sortHint(option)}</span>
                  )}
                </button>
              );
            })}
          </div>
        </Popout>
      )}

      {arrangeOpen && arrangeAnchor && !(hydrated && deepField) && (
        <Popout
          anchor={arrangeAnchor}
          align="left"
          side={variant === "tab" ? "top" : "bottom"}
          width="w-56"
          onClose={() => setArrangeOpen(false)}
          hook={{ "data-arrange-panel": "" }}
        >
          <div className={`${MENU.group} max-h-[60vh] overflow-y-auto`}>
            {ARRANGE_OPTIONS.map((option) => {
              const on = arrange === option;
              return (
                <button
                  key={option}
                  type="button"
                  data-arrange-choice={option}
                  aria-pressed={on}
                  onClick={() => {
                    if (!on) setArrange(option);
                    setArrangeOpen(false);
                  }}
                  className={`${BTN.actionRow} flex items-center gap-2 ${on ? "bg-spot text-ink" : "text-ink-2 hover:text-ink"}`}
                >
                  <span className="min-w-0 flex-1 truncate">{lensName(option)}</span>
                </button>
              );
            })}
          </div>
        </Popout>
      )}

      {selection &&
        !mini &&
        !(hydrated && deepField) &&
        (!drawerEditing || (!drawerCovers && selection.noteId !== drawerNoteId)) && (
          <div
            ref={panelRef}
            data-space-panel
            data-node-panel
            inert={chromeHidden}
            aria-hidden={chromeHidden}
            className={`absolute left-0 top-0 w-60 text-xs transition-opacity duration-150 ease-out motion-reduce:transition-none ${chromeHidden ? "pointer-events-none opacity-0" : "opacity-100"}`}
            style={{ willChange: "transform" }}
          >
            <NodePanelCard
              title={selection.title}
              isTask={selection.isTask}
              isGoal={selection.tier === "moon"}
              noteId={selection.noteId}
              status={selection.status}
              meta={
                selection.isFolder
                  ? selection.memberCount === 1
                    ? tm("folderCountOne")
                    : tm("folderCount", { n: selection.memberCount ?? 0 })
                  : selection.tier === "phantom"
                    ? tm("phantom")
                    : selection.isTask
                      ? tm("taskStatus", {
                          status:
                            selection.status === "done"
                              ? tm("statusDone")
                              : (selectionColumn?.title ?? tm("statusOpen")),
                        })
                      : selection.tier === "center"
                        ? tm("centerOfCorpus")
                        : tm("note")
              }
              summary={snippet(notes.find((n) => n.id === selection.noteId)?.content_md ?? "", 175)}
              viewTransitionName="mind-drawer-note"
              onTitleClick={
                selection.noteId &&
                selection.tier !== "center" &&
                !selection.isFolder &&
                (heldNoteId === null || selection.noteId !== heldNoteId)
                  ? () => openNote(selection)
                  : undefined
              }
              titleActionLabel={
                selection.noteId &&
                selection.tier !== "center" &&
                !selection.isFolder &&
                (heldNoteId === null || selection.noteId !== heldNoteId)
                  ? tm("openNote")
                  : undefined
              }
            >
              {selection.isFolder && (
                <>
                  <div className={MENU.panelSeparator} />
                  <div className={MENU.group}>
                    <Button
                      size="small"
                      variant="menuRow"
                      icon="project"
                      data-step-in
                      onClick={() => {
                        const root = selection.title;
                        selectedRef.current = null;
                        focusRef.current = null;
                        setSelection(null);
                        setFocusMode("focus");
                        setFocusScope({ kind: "project", folder: root });
                      }}
                    >
                      {tm("stepIn")}
                    </Button>
                  </div>
                </>
              )}

              {selection.tier !== "center" && !selection.isFolder && (
                <>
                  <div className={MENU.panelSeparator} />
                  <div className={MENU.group}>
                    {selection.tier !== "center" &&
                      (heldNoteId === null || selection.noteId !== heldNoteId) && (
                        <Button
                          size="small"
                          variant="menuRow"
                          icon={selection.noteId ? "file" : "write"}
                          data-node-panel-open
                          onClick={() => openNote(selection)}
                        >
                          {selection.noteId ? tm("openNote") : tm("createThisNote")}
                        </Button>
                      )}
                    {selection.pinned && selection.noteId && (
                      <Button
                        size="small"
                        variant="menuRow"
                        icon="pin"
                        data-unpin
                        onClick={() => {
                          const noteId = selection.noteId;
                          if (!noteId) return;
                          const previous = pinsRef.current.get(noteId);
                          void clearPin(noteId)
                            .then(() => {
                              pinsRef.current.delete(noteId);
                              setPinned(pinsRef.current.size);
                              const body = bodiesRef.current.get(selection.id);
                              if (body) body.node.pinned = false;
                              setSelection({ ...selection, pinned: false });
                              bumpLayout();
                            })
                            .catch(() => {
                              if (previous) pinsRef.current.set(noteId, previous);
                              setPinned(pinsRef.current.size);
                              const body = bodiesRef.current.get(selection.id);
                              if (body) body.node.pinned = true;
                              setSelection({ ...selection, pinned: true });
                            });
                        }}
                      >
                        {tm("unpin")}
                      </Button>
                    )}
                    {selection.noteId && selection.tier !== "phantom" && (
                      <Button
                        size="small"
                        variant="menuRow"
                        icon="goal"
                        data-goal-toggle
                        onClick={() => {
                          const noteId = selection.noteId;
                          if (!noteId) return;
                          const wantGoal = selection.tier !== "moon";
                          void setGoal(noteId, wantGoal)
                            .then(() => {
                              setPanelMsg(null);
                              refresh();
                            })
                            .catch(() => {
                              setPanelMsg(tm("didntSave"));
                            });
                        }}
                      >
                        {selection.tier === "moon" ? tm("noLongerGoal") : tm("makeGoal")}
                      </Button>
                    )}
                  </div>
                </>
              )}
              {selection.pinned && selection.noteId && (
                <>
                  <div className={MENU.panelSeparator} />
                  <div className="px-3 py-1.5">
                    <input
                      type="text"
                      data-room-input
                      value={roomDraft}
                      onChange={(e) => setRoomDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (isComposingKey(e.nativeEvent)) return;
                        if (e.key !== "Enter") return;
                        e.preventDefault();
                        const noteId = selection.noteId;
                        if (!noteId) return;
                        const name = roomDraft.trim();
                        void (async () => {
                          if (name) {
                            const roomId = await createRoom(name);
                            await setPinRoom(noteId, roomId);
                          } else {
                            await setPinRoom(noteId, null);
                          }
                          await sweepEmptyRooms();
                          setPanelMsg(name ? tm("inRoom", { name }) : tm("outOfRoom"));
                          bumpLayout();
                          refresh();
                        })().catch(() => {
                          setPanelMsg(tm("didntSave"));
                        });
                      }}
                      placeholder={tm("roomPlaceholder")}
                      aria-label={tm("roomAssignAria")}
                      className="w-full border border-line bg-bg px-1.5 py-0.5 text-2xs text-ink outline-none placeholder:text-ink-2 focus:border-line-strong"
                    />
                  </div>
                </>
              )}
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
