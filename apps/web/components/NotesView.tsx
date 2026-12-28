"use client";
import { CompactActions } from "./CompactActions";
import { useCompact, useCreationProject } from "@/lib/compact";
import { CARD } from "@/components/ui/cardStyles";
import { useRouter } from "@/lib/router";
import { useEffect, useMemo, useRef, useState } from "react";
import { ContextMenu, useNoteMenu } from "@/components/ContextMenu";
import { EV } from "@/lib/events";
import { PixelIcon } from "@/components/PixelIcon";
import { Button } from "@/components/ui/Button";
import { WorkIcon } from "@/components/WorkIcon";
import { MaterialFilterPopout } from "@/components/ScopeFilterPopouts";
import { NotesMindPage } from "@/components/NotesMindPage";
import { useDuoPosture } from "@/lib/duo";
import { CorpusPane } from "@/components/CorpusPane";
import { TabPage } from "@/components/TabPage";
import { TabSearchControl } from "@/components/TabSearchControl";
import { Popout } from "@/components/ui/Popout";
import { SortPopout } from "@/components/ui/SortPopout";
import { TabControlGroup } from "@/components/ui/TabControlGroup";
import { deleteFolder, listFolders, setFolder, type CorpusNote } from "@/lib/corpus";
import { ProjectBirth } from "@/components/ProjectBirth";
import { ProjectDeleteWarning } from "@/components/ProjectDeleteWarning";
import { togglePinnedNote, usePinnedNotes } from "@/lib/notepins";
import {
  isNotesActivityFilter,
  NOTE_ACTIVITY_FILTER_KEY,
  NOTES_ACTIVITY_EVENT,
  type NotesActivityFilter,
} from "@/lib/notefilters";
import { FolderPicker } from "@/components/FolderPicker";
import { shelfChips } from "@/lib/keywords";
import { BTN, HIGHLIGHT, MENU, SCROLL, TAB_CONTROL } from "@/lib/ui";
import { TemplateButton } from "./NoteFiles";
import { createTypedTemplateNote, type TypedNoteKind } from "@/lib/newnote";
import { cmpBy, useSortSpec, type SortDir } from "@/lib/sort";
import type { MindFilter } from "@/lib/mindview";
import { excerpt, snippet } from "@/lib/text";
import { timeAgoShort } from "@/lib/time";
import { useCorpus } from "@/lib/store";
import { useMasonry } from "@/lib/useMasonry";
import { useLang, useT } from "@/lib/i18n";
import { APPS } from "@/locales/apps";
import { MIND } from "@/locales/mind";
import { NOTES } from "@/locales/notes";
const SORTS = [
  { key: "updated", msg: "updated" },
  { key: "created", msg: "created" },
  { key: "title", msg: "titleSort" },
] as const;
const NOTE_FILTER_KEY = "om-notes-filter";
const NOTE_VIEW_KEY = "om-notes-view";
type NotesViewMode = "cards" | "masonry" | "list";
const MASONRY_TILE = "absolute left-0 top-0 w-[var(--masonry-column)]";
const LIST_LEAD_COLUMN = "w-[48%] sm:w-[34%]";
const NOTE_FILTERS = ["all", "notes", "tasks", "goals"] as const satisfies readonly MindFilter[];
const NATURAL = {
  updated: "desc",
  created: "desc",
  title: "asc",
} as const;
function matchesMaterial(note: CorpusNote, filter: MindFilter): boolean {
  if (filter === "all") return true;
  if (filter === "notes") return note.kind !== "task";
  if (filter === "goals") return note.kind === "task" && note.is_goal === 1;
  return note.kind === "task" && note.is_goal !== 1;
}
function matchesActivity(
  note: CorpusNote,
  filter: NotesActivityFilter,
  pinnedIds: readonly string[],
): boolean {
  if (filter === "pinned") return pinnedIds.includes(note.id);
  return true;
}
function matchesSearch(note: CorpusNote, needle: string): boolean {
  if (!needle) return true;
  return (
    note.title.toLocaleLowerCase().includes(needle) ||
    note.content_md.toLocaleLowerCase().includes(needle) ||
    (note.folder?.toLocaleLowerCase().includes(needle) ?? false) ||
    note.tags.some((tag) => tag.toLocaleLowerCase().includes(needle))
  );
}
export function NotesView() {
  const t = useT(NOTES);
  const ta = useT(APPS);
  const tm = useT(MIND);
  const lang = useLang();
  const { ready, notes, open, version, startDraft, refresh, reportReadError } = useCorpus();
  const router = useRouter();
  const {
    spec: sort,
    selectKey: selectSortKey,
    setDirection: setSortDirection,
  } = useSortSpec("om-sort-notes", { key: "updated", dir: "desc" }, NATURAL);
  const [materialFilter, setMaterialFilter] = useState<MindFilter>("all");
  const [activityFilter, setActivityFilter] = useState<NotesActivityFilter>("all");
  const [tagsOpen, setTagsOpen] = useState(false);
  const { active: compact } = useCompact();
  const [chosenView, setView] = useState<NotesViewMode | null>(null);
  const view = chosenView ?? (compact ? "list" : "cards");
  const tiled = view !== "list";
  const masonry = view === "masonry";
  const collectionRef = useRef<HTMLDivElement>(null);
  useMasonry(collectionRef, masonry);
  const [searchQuery, setSearchQuery] = useState("");
  const searchNeedle = searchQuery.trim().toLocaleLowerCase();
  useEffect(() => {
    try {
      const saved = localStorage.getItem(NOTE_FILTER_KEY);
      if (NOTE_FILTERS.includes(saved as MindFilter)) setMaterialFilter(saved as MindFilter);
      const savedActivity = localStorage.getItem(NOTE_ACTIVITY_FILTER_KEY);
      if (savedActivity === "all" || savedActivity === "recent" || savedActivity === "pinned")
        setActivityFilter(savedActivity);
      const savedView = localStorage.getItem(NOTE_VIEW_KEY);
      if (savedView === "list" || savedView === "masonry" || savedView === "cards") setView(savedView);
    } catch {}
  }, []);
  const pickMaterialFilter = (next: MindFilter) => {
    setMaterialFilter(next);
    try {
      localStorage.setItem(NOTE_FILTER_KEY, next);
    } catch {}
  };
  const pickView = (next: NotesViewMode) => {
    setView(next);
    try {
      localStorage.setItem(NOTE_VIEW_KEY, next);
    } catch {}
  };
  const pickActivityFilter = (next: NotesActivityFilter) => {
    setActivityFilter(next);
    try {
      localStorage.setItem(NOTE_ACTIVITY_FILTER_KEY, next);
    } catch {}
  };
  useEffect(() => {
    const onRequested = (event: Event) => {
      const next = (event as CustomEvent<unknown>).detail;
      if (isNotesActivityFilter(next)) setActivityFilter(next);
    };
    window.addEventListener(NOTES_ACTIVITY_EVENT, onRequested);
    return () => window.removeEventListener(NOTES_ACTIVITY_EVENT, onRequested);
  }, []);
  useEffect(() => {
    if (activityFilter !== "recent") return;
    selectSortKey("updated");
    setSortDirection("desc");
  }, [activityFilter]);
  const filterName =
    materialFilter === "notes"
      ? tm("filterNotes")
      : materialFilter === "tasks"
        ? tm("filterTasks")
        : materialFilter === "goals"
          ? tm("filterGoals")
          : tm("filterAll");
  const sortName = (key: string) =>
    key === "created" ? t("created") : key === "title" ? t("titleSort") : t("updated");
  const directionChoices: {
    dir: SortDir;
    label: string;
  }[] =
    sort.key === "title"
      ? [
          { dir: "asc", label: ta("sortAZ") },
          { dir: "desc", label: ta("sortZA") },
        ]
      : [
          { dir: "desc", label: ta("sortNewerFirst") },
          { dir: "asc", label: ta("sortOlderFirst") },
        ];
  const directionName = directionChoices.find((choice) => choice.dir === sort.dir)?.label ?? "";
  const filterBtnRef = useRef<HTMLButtonElement>(null);
  const sortBtnRef = useRef<HTMLButtonElement>(null);
  const newBtnRef = useRef<HTMLButtonElement>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const [filterAnchor, setFilterAnchor] = useState<DOMRect | null>(null);
  const [sortAnchor, setSortAnchor] = useState<DOMRect | null>(null);
  const [newAnchor, setNewAnchor] = useState<DOMRect | null>(null);
  const [folders, setFolders] = useState<
    {
      folder: string;
      count: number;
      description: string | null;
    }[]
  >([]);
  const [activeFolder, setActiveFolder] = useState<string | null>(null);
  const [activeChip, setActiveChip] = useState<string | null>(null);
  const pinnedIds = usePinnedNotes();
  useEffect(() => {
    if (!ready) return;
    let dead = false;
    void listFolders()
      .then((rows) => {
        if (!dead) setFolders(rows);
      })
      .catch((error) => {
        if (!dead) reportReadError(error);
      });
    return () => {
      dead = true;
    };
  }, [ready, version, reportReadError]);
  const chips = useMemo(() => shelfChips(notes), [notes]);
  const chip = activeChip ? (chips.find((c) => c.word === activeChip) ?? null) : null;
  const docs = useMemo(() => {
    let rows = notes;
    if (activeFolder) {
      rows = rows.filter(
        (n) => n.folder === activeFolder || (n.folder?.startsWith(activeFolder + "/") ?? false),
      );
    }
    if (chip) rows = rows.filter((n) => chip.ids.has(n.id));
    rows = rows.filter((note) => matchesMaterial(note, materialFilter));
    rows = rows.filter((note) => matchesActivity(note, activityFilter, pinnedIds));
    rows = rows.filter((note) => matchesSearch(note, searchNeedle));
    const copy = [...rows];
    copy.sort((a, b) =>
      sort.key === "updated"
        ? cmpBy(a.updated_at, b.updated_at, sort.dir)
        : sort.key === "created"
          ? cmpBy(a.created_at, b.created_at, sort.dir)
          : cmpBy(a.title, b.title, sort.dir),
    );
    if (pinnedIds.length > 0) {
      return [
        ...copy.filter((n) => pinnedIds.includes(n.id)),
        ...copy.filter((n) => !pinnedIds.includes(n.id)),
      ];
    }
    return copy;
  }, [notes, sort, activeFolder, chip, materialFilter, activityFilter, searchNeedle, pinnedIds]);
  const flat = activeFolder !== null || chip !== null || activityFilter !== "all";
  const loose = flat ? docs : docs.filter((n) => !n.folder);
  const decks = useMemo(() => {
    if (flat) return [];
    const rows = folders.map(({ folder, description }) => {
      const materialMembers = notes.filter(
        (note) =>
          note.folder === folder &&
          matchesMaterial(note, materialFilter) &&
          matchesActivity(note, activityFilter, pinnedIds),
      );
      const folderMatches = folder.toLocaleLowerCase().includes(searchNeedle);
      const members = folderMatches
        ? materialMembers
        : materialMembers.filter((note) => matchesSearch(note, searchNeedle));
      const latest = Math.max(0, ...members.map((m) => m.updated_at));
      const born = Math.max(0, ...members.map((m) => m.created_at));
      return { folder, members, description, latest, born };
    });
    const visibleRows = rows.filter(
      (row) =>
        row.members.length > 0 ||
        (materialFilter === "all" &&
          activityFilter === "all" &&
          (!searchNeedle || row.folder.toLocaleLowerCase().includes(searchNeedle))),
    );
    visibleRows.sort((a, b) =>
      sort.key === "title"
        ? cmpBy(a.folder, b.folder, sort.dir)
        : sort.key === "created"
          ? cmpBy(a.born, b.born, sort.dir)
          : cmpBy(a.latest, b.latest, sort.dir),
    );
    return visibleRows;
  }, [flat, folders, materialFilter, activityFilter, pinnedIds, notes, searchNeedle, sort]);
  const duoPosture = useDuoPosture();
  const onDesk = duoPosture === "desk";
  const listInPage = onDesk || duoPosture === "book";
  useCreationProject(listInPage ? null : activeFolder || null);
  const [boxNoteId, setBoxNoteId] = useState<string | null>(null);
  const openNote = (note: CorpusNote) => {
    if (onDesk) {
      setBoxNoteId(note.id);
      return;
    }
    open(note.id);
    router.push("/write");
  };
  const [projectOpen, setProjectOpen] = useState(false);
  const startNote = () => {
    setNewOpen(false);
    startDraft(activeFolder);
    router.push("/write");
  };
  const startTypedNote = async (kind: TypedNoteKind) => {
    setNewOpen(false);
    router.push("/write");
    try {
      const id = await createTypedTemplateNote(kind, lang);
      if (activeFolder) await setFolder(id, activeFolder);
      await refresh();
      open(id);
    } catch (error) {
      console.error("[notes-new-menu] creation failed", error);
    }
  };
  const DRAG_TYPE = "application/x-openmindestro-note";
  const [dropOn, setDropOn] = useState<string | null>(null);
  const fileInto = (noteId: string, folder: string) => {
    setDropOn(null);
    void setFolder(noteId, folder)
      .then(() => refresh())
      .catch((err) => console.warn("[folder] not moved:", err));
  };
  const [deckMenu, setDeckMenu] = useState<{
    x: number;
    y: number;
    folder: string;
    count: number;
  } | null>(null);
  const [deleteAsk, setDeleteAsk] = useState<{
    folder: string;
    count: number;
  } | null>(null);
  const [menu, setMenu] = useState<{
    x: number;
    y: number;
    note: CorpusNote;
  } | null>(null);
  const [folderPick, setFolderPick] = useState<{
    x: number;
    y: number;
    note: CorpusNote;
  } | null>(null);
  const cardMenuItems = useNoteMenu(
    (id) => {
      open(id);
      router.push("/write");
    },
    {
      pinnedIds,
      onTogglePin: (id) => void togglePinnedNote(id),
      onMove: (note) => {
        if (menu) setFolderPick({ x: menu.x, y: menu.y, note });
      },
    },
  );
  const page = (
    <TabPage
      title={t("title")}
      meta={
        <span data-notes-count className="text-xs text-ink-2">
          {docs.length}
        </span>
      }
      controls={
        <>
          <span className="flex-1" />
          <CompactActions />
          <Button
            ref={newBtnRef}
            size="large"
            variant="primary"
            icon="write"
            trailingIcon="chevronDown"
            data-notes-tab-new
            aria-haspopup="menu"
            aria-expanded={newOpen}
            onClick={() => {
              setFilterOpen(false);
              setSortOpen(false);
              const rect = newBtnRef.current?.getBoundingClientRect();
              if (rect) setNewAnchor(rect);
              setNewOpen((open) => !open);
            }}
            className="aria-expanded:bg-spot aria-expanded:text-ink"
          >
            {tm("createNew")}
          </Button>
          {!listInPage && (
            <div data-tab-secondary-row="notes" className={TAB_CONTROL.secondaryRow}>
              <div data-tab-control-cluster="notes" className={TAB_CONTROL.contextLeft}>
                <TabControlGroup data-notes-tool-group>
                  <button
                    ref={filterBtnRef}
                    type="button"
                    data-notes-filter
                    data-notes-filter-now={materialFilter}
                    data-notes-activity-now={activityFilter}
                    aria-expanded={filterOpen}
                    title={`${t("filters")}: ${filterName}`}
                    onClick={() => {
                      setSortOpen(false);
                      setNewOpen(false);
                      const rect = filterBtnRef.current?.getBoundingClientRect();
                      if (rect) setFilterAnchor(rect);
                      setFilterOpen((open) => !open);
                    }}
                    className={`${TAB_CONTROL.segment} max-w-32 aria-expanded:bg-spot`}
                  >
                    <PixelIcon name="filter" size={12} />
                    <span className={`truncate ${TAB_CONTROL.floorYieldLabel}`}>{filterName}</span>
                  </button>
                  <button
                    ref={sortBtnRef}
                    type="button"
                    data-notes-sort
                    data-notes-sort-now={sort.key}
                    data-notes-sort-dir={sort.dir}
                    aria-expanded={sortOpen}
                    title={`${ta("sortBy")}: ${sortName(sort.key)}, ${directionName}`}
                    onClick={() => {
                      setFilterOpen(false);
                      setNewOpen(false);
                      const rect = sortBtnRef.current?.getBoundingClientRect();
                      if (rect) setSortAnchor(rect);
                      setSortOpen((open) => !open);
                    }}
                    className={`${TAB_CONTROL.segment} max-w-48 aria-expanded:bg-spot`}
                  >
                    <PixelIcon name="sort" size={12} />
                    <span className="truncate">{sortName(sort.key)}</span>
                    <span className="truncate text-ink-2 max-lg:hidden">· {directionName}</span>
                  </button>
                  <span aria-hidden className={TAB_CONTROL.groupSeparator} />
                  <TabSearchControl
                    surface="notes"
                    value={searchQuery}
                    label={t("searchNotes")}
                    clearLabel={t("clearSearch")}
                    enabled={!filterOpen && !sortOpen && !newOpen}
                    onChange={setSearchQuery}
                    onOpen={() => {
                      setFilterOpen(false);
                      setSortOpen(false);
                      setNewOpen(false);
                    }}
                  />
                </TabControlGroup>
              </div>
              <div data-notes-view-group className={TAB_CONTROL.displayRight}>
                {(
                  [
                    { key: "cards", msg: "viewCards", icon: "notes" },
                    { key: "masonry", msg: "viewMasonry", icon: "masonry" },
                    { key: "list", msg: "viewList", icon: "listBox" },
                  ] as const
                ).map((face) => (
                  <Button
                    key={face.key}
                    size={TAB_CONTROL.displayChoiceSize}
                    variant="choice"
                    selected={view === face.key}
                    icon={face.icon}
                    data-notes-view-pick={face.key}
                    title={t(face.msg)}
                    onClick={() => pickView(face.key)}
                  >
                    <span className={TAB_CONTROL.floorYieldLabel}>{t(face.msg)}</span>
                  </Button>
                ))}
              </div>
            </div>
          )}
        </>
      }
    >
      {newOpen && newAnchor && (
        <Popout
          anchor={newAnchor}
          align="right"
          width="w-48"
          onClose={() => setNewOpen(false)}
          hook={{ "data-notes-tab-new-menu": "" }}
        >
          <div className={MENU.group}>
            <button
              type="button"
              data-notes-tab-new-note
              onClick={startNote}
              className={`${BTN.actionRow} flex items-center gap-2 text-xs text-ink`}
            >
              <PixelIcon name="file" size={12} />
              <span className="min-w-0 flex-1 truncate">{tm("createNote")}</span>
            </button>
            <button
              type="button"
              data-notes-tab-new-task
              onClick={() => void startTypedNote("task")}
              className={`${BTN.actionRow} flex items-center gap-2 text-xs text-ink`}
            >
              <PixelIcon name="task" size={12} />
              <span className="min-w-0 flex-1 truncate">{tm("createTask")}</span>
            </button>
            <button
              type="button"
              data-notes-tab-new-goal
              onClick={() => void startTypedNote("goal")}
              className={`${BTN.actionRow} flex items-center gap-2 text-xs text-ink`}
            >
              <PixelIcon name="goal" size={12} />
              <span className="min-w-0 flex-1 truncate">{tm("createGoal")}</span>
            </button>
            <TemplateButton menu close={() => setNewOpen(false)} />
            <div aria-hidden data-notes-tab-new-separator="project" className={MENU.separator} />
            <button
              type="button"
              data-notes-tab-new-project
              onClick={() => {
                setNewOpen(false);
                setProjectOpen(true);
              }}
              className={`${BTN.actionRow} flex items-center gap-2 text-xs text-ink`}
            >
              <PixelIcon name="project" size={12} />
              <span className="min-w-0 flex-1 truncate">{tm("createProject")}</span>
            </button>
            <div aria-hidden data-notes-tab-new-separator="import" className={MENU.separator} />
            <button
              type="button"
              data-notes-tab-new-import
              onClick={() => {
                setNewOpen(false);
                window.dispatchEvent(new Event(EV.quickImport));
              }}
              className={`${BTN.actionRow} flex items-center gap-2 text-xs text-ink`}
            >
              <PixelIcon name="download" size={12} />
              <span className="min-w-0 flex-1 truncate">{tm("createImport")}</span>
            </button>
          </div>
        </Popout>
      )}

      {listInPage ? (
        <div data-duo-notes-list className="flex min-h-0 flex-1 flex-col">
          {projectOpen && (
            <ProjectBirth
              onBorn={() => {
                setProjectOpen(false);
                void refresh();
              }}
              onCancel={() => setProjectOpen(false)}
            />
          )}
          <CorpusPane onOpenNote={setBoxNoteId} />
        </div>
      ) : (
        <div data-notes-scroll-shell data-floor-bleed className={`-mx-6 ${SCROLL.viewportFade}`}>
          <div data-notes-scroll className="h-full min-h-0 overflow-y-auto">
            <div className="px-6 pb-6">
              {projectOpen && (
                <ProjectBirth
                  onBorn={() => {
                    setProjectOpen(false);
                    void refresh();
                  }}
                  onCancel={() => setProjectOpen(false)}
                />
              )}

              <div
                data-notes-activity
                className={`${HIGHLIGHT.group} mt-3 flex max-w-full flex-wrap items-center gap-1 text-xs`}
              >
                {(
                  [
                    { key: "all", label: t("all"), icon: "notes" },
                    { key: "recent", label: t("filterRecent"), icon: "history" },
                    { key: "pinned", label: t("filterPinned"), icon: "pin" },
                  ] as const
                ).map((option) => (
                  <button
                    key={option.key}
                    type="button"
                    data-notes-activity-choice={option.key}
                    aria-pressed={activityFilter === option.key}
                    onClick={() => pickActivityFilter(option.key)}
                    className={`${BTN.pill(activityFilter === option.key)} inline-flex h-7 items-center gap-1.5 rounded-corner-sm border border-transparent px-2`}
                  >
                    <PixelIcon name={option.icon} size={12} />
                    {option.label}
                  </button>
                ))}
                {activeFolder === null && chips.length > 0 && (
                  <button
                    type="button"
                    data-notes-tags-toggle
                    aria-expanded={tagsOpen}
                    onClick={() => setTagsOpen((open) => !open)}
                    className={`${BTN.suggest(tagsOpen)} inline-flex h-7 items-center gap-1.5 px-2`}
                  >
                    <PixelIcon name="tags" size={12} />
                    <span>
                      {t("filterTags")}
                      {chip ? ` · ${chip.tagged ? "#" : ""}${chip.word}` : ""}
                    </span>
                    <PixelIcon name={tagsOpen ? "chevronUp" : "chevronDown"} size={10} />
                  </button>
                )}
              </div>

              {activeFolder === null && tagsOpen && chips.length > 0 && (
                <div
                  data-notes-tags-panel
                  className={`${HIGHLIGHT.group} mt-1.5 flex max-h-32 max-w-full flex-wrap content-start items-center gap-1 overflow-y-auto rounded-corner border border-line bg-surface p-2 text-xs`}
                >
                  <button
                    type="button"
                    data-notes-tag="__all"
                    aria-pressed={activeChip === null}
                    onClick={() => setActiveChip(null)}
                    className={`${BTN.pill(activeChip === null)} inline-flex h-7 items-center rounded-corner-sm border border-transparent px-2`}
                  >
                    {t("all")}
                  </button>
                  {chips.map((item) => (
                    <button
                      key={item.word}
                      type="button"
                      data-notes-tag={item.word}
                      aria-pressed={activeChip === item.word}
                      onClick={() =>
                        setActiveChip((current) => (current === item.word ? null : item.word))
                      }
                      className={`${BTN.pill(activeChip === item.word)} inline-flex h-7 items-center rounded-corner-sm border border-transparent px-2`}
                    >
                      {item.tagged ? `#${item.word}` : item.word} ({item.count})
                    </button>
                  ))}
                </div>
              )}

              {activeFolder !== null && (
                <div className="mt-3 flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    data-notes-back
                    data-folder-drop=""
                    data-drop-over={dropOn === "" ? "" : undefined}
                    aria-label={t("clearFolder")}
                    onClick={() => setActiveFolder(null)}
                    onDragOver={(event) => {
                      if (!event.dataTransfer.types.includes(DRAG_TYPE)) return;
                      event.preventDefault();
                      event.dataTransfer.dropEffect = "move";
                      setDropOn("");
                    }}
                    onDragLeave={() => setDropOn((cur) => (cur === "" ? null : cur))}
                    onDrop={(event) => {
                      event.preventDefault();
                      const id = event.dataTransfer.getData(DRAG_TYPE);
                      setDropOn(null);
                      if (id) {
                        void setFolder(id, null)
                          .then(() => refresh())
                          .catch((err) => console.warn("[folder] not moved:", err));
                      }
                    }}
                    className={`inline-flex h-7 items-center px-2 ${
                      dropOn === ""
                        ? "rounded-corner-sm border border-ink bg-spot text-ink"
                        : `rounded-corner-sm border border-transparent ${BTN.pill(false)}`
                    }`}
                  >
                    ← {t("all")}
                  </button>
                  <span className="inline-flex items-center gap-1.5 text-sm font-medium text-ink">
                    <span className="text-ink-2">
                      <PixelIcon name="project" size={13} />
                    </span>
                    {activeFolder}
                  </span>
                  <span className="text-ink-2">
                    {docs.length === 1 ? t("oneNote") : t("nNotes", { n: docs.length })}
                  </span>
                </div>
              )}

              {ready && activeFolder === null && docs.length === 0 && decks.length === 0 && (
                <p className="mt-8 text-sm text-ink-2">
                  {chip || materialFilter !== "all" || activityFilter !== "all" || searchNeedle
                    ? t("nothingMatches")
                    : t("emptyWriteFirst")}
                </p>
              )}

              {ready &&
                activeFolder !== null &&
                docs.length === 0 &&
                (materialFilter !== "all" || activityFilter !== "all" || Boolean(searchNeedle)) && (
                  <p className="mt-8 text-sm text-ink-2">{t("nothingMatches")}</p>
                )}

              <div
                ref={collectionRef}
                data-notes-collection
                data-notes-scope={activeFolder ?? "all"}
                data-notes-view={view}
                className={
                  view === "cards"
                    ? "mt-4 grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-3"
                    : masonry
                      ? "relative mt-4"
                      : "mt-4 flex flex-col gap-1.5"
                }
              >
                {ready &&
                  activeFolder !== null &&
                  docs.length === 0 &&
                  materialFilter === "all" &&
                  activityFilter === "all" &&
                  !searchNeedle && (
                    <button
                      type="button"
                      data-project-note-ghost={activeFolder}
                      onClick={startNote}
                      className={`flex w-full items-start justify-center rounded-corner border border-dashed border-line-strong bg-surface text-left text-ink-2 hover:bg-spot hover:text-ink ${
                        tiled
                          ? "paper-card min-h-28 flex-col gap-2 p-4"
                          : "min-h-14 flex-row items-center gap-2 px-3 py-2"
                      } ${masonry ? MASONRY_TILE : ""}`}
                    >
                      <span className="inline-flex items-center gap-2 text-sm font-medium">
                        <PixelIcon name="write" size={14} />
                        {t("addNewNote")}
                      </span>
                      <span className="text-xs">{t("addNewNoteHint")}</span>
                    </button>
                  )}
                {decks.map((deck) => {
                  return (
                    <div
                      key={deck.folder}
                      data-folder-card={deck.folder}
                      data-folder-drop={deck.folder}
                      data-drop-over={dropOn === deck.folder ? "" : undefined}
                      onDragOver={(event) => {
                        if (!event.dataTransfer.types.includes(DRAG_TYPE)) return;
                        event.preventDefault();
                        event.dataTransfer.dropEffect = "move";
                        setDropOn(deck.folder);
                      }}
                      onDragLeave={() => setDropOn((cur) => (cur === deck.folder ? null : cur))}
                      onDrop={(event) => {
                        event.preventDefault();
                        const id = event.dataTransfer.getData(DRAG_TYPE);
                        if (id) fileInto(id, deck.folder);
                        else setDropOn(null);
                      }}
                      className={masonry ? MASONRY_TILE : "relative"}
                    >
                      {tiled ? (
                        <div
                          aria-hidden
                          className="absolute -top-1.5 left-2 right-2 h-6 rounded-corner border border-line-strong bg-spot"
                        />
                      ) : null}
                      <button
                        type="button"
                        data-project-card={deck.folder}
                        onClick={() => {
                          setActiveChip(null);
                          setActiveFolder(deck.folder);
                        }}
                        className={`relative flex w-full rounded-corner border bg-surface text-left ${
                          view === "cards"
                            ? "h-full flex-col gap-1.5 p-3"
                            : masonry
                              ? "flex-col gap-1.5 p-3"
                              : "min-h-14 items-center gap-3 px-3 py-2 pr-10"
                        } ${
                          dropOn === deck.folder
                            ? "border-ink bg-spot"
                            : "border-line-strong hover:bg-spot"
                        }`}
                      >
                        <div
                          className={
                            tiled
                              ? "flex items-baseline gap-1.5"
                              : `flex min-w-0 shrink-0 items-center gap-1.5 ${LIST_LEAD_COLUMN}`
                          }
                        >
                          <span className="inline-flex shrink-0 translate-y-px items-center text-ink-2">
                            <PixelIcon name="project" size={12} />
                          </span>
                          <span className="truncate text-sm font-medium text-ink">{deck.folder}</span>
                        </div>
                        <p className="min-w-0 flex-1 text-xs leading-relaxed text-ink-2 line-clamp-3">
                          {deck.description ||
                            deck.members
                              .slice(0, 3)
                              .map((n) => n.title || snippet(n.content_md, 28))
                              .filter(Boolean)
                              .join(" · ")}
                        </p>
                        <div
                          className={`flex shrink-0 items-center gap-2 text-3xs text-ink-2 ${view === "list" ? "max-sm:hidden" : ""}`}
                        >
                          <span>
                            {deck.members.length === 1
                              ? t("oneNote")
                              : t("nNotes", { n: deck.members.length })}
                          </span>
                          <span className="flex-1" />
                          {deck.latest > 0 && <span>{timeAgoShort(deck.latest)}</span>}

                          <span aria-hidden className="w-7 shrink-0" />
                        </div>
                      </button>

                      <button
                        type="button"
                        data-folder-more={deck.folder}
                        aria-label={t("folderActions", { name: deck.folder })}
                        onClick={(event) => {
                          event.stopPropagation();
                          const r = event.currentTarget.getBoundingClientRect();
                          setDeckMenu({
                            x: Math.round(r.left),
                            y: Math.round(r.bottom + 4),
                            folder: deck.folder,
                            count: deck.members.length,
                          });
                        }}
                        className={`absolute right-1 grid size-8 place-items-center rounded-corner-sm text-ink-2 hover:bg-spot hover:text-ink ${
                          tiled ? "bottom-1" : "top-1/2 -translate-y-1/2"
                        }`}
                      >
                        <PixelIcon name="more" size={14} />
                      </button>
                    </div>
                  );
                })}
                {loose.map((note) => {
                  const isTask = note.kind === "task";
                  const isDone = note.task_status === "done";
                  return (
                    <div
                      key={note.id}
                      data-note-anchor={note.id}
                      className={masonry ? MASONRY_TILE : "relative"}
                      draggable
                      data-note-drag={note.title}
                      onDragStart={(event) => {
                        event.dataTransfer.effectAllowed = "move";
                        event.dataTransfer.setData(DRAG_TYPE, note.id);
                        event.dataTransfer.setData("text/plain", note.title || t("untitled"));
                      }}
                      onDragEnd={() => setDropOn(null)}
                    >
                      <button
                        type="button"
                        data-note-card={note.title}
                        onClick={() => openNote(note)}
                        onContextMenu={(event) => {
                          event.preventDefault();
                          setMenu({ x: event.clientX, y: event.clientY, note });
                        }}
                        className={`flex w-full ${CARD.authored} ${CARD.interactive} ${
                          view === "cards"
                            ? "paper-card h-full flex-col gap-1.5 p-3"
                            : masonry
                              ? "paper-card flex-col gap-1.5 p-3"
                              : "min-h-14 items-center gap-3 px-3 py-2 pr-10"
                        }`}
                      >
                        <div
                          className={`flex min-w-0 gap-1.5 ${
                            tiled ? "items-baseline pr-3" : `shrink-0 items-center ${LIST_LEAD_COLUMN}`
                          }`}
                        >
                          {pinnedIds.includes(note.id) && (
                            <span
                              data-note-pinned
                              aria-hidden
                              className="shrink-0 translate-y-px text-ink-2"
                            >
                              <PixelIcon name="pin" size={11} />
                            </span>
                          )}
                          {isTask && (
                            <WorkIcon
                              goal={note.is_goal === 1}
                              noteId={note.id}
                              status={note.task_status}
                            />
                          )}
                          {!isTask && (
                            <span
                              data-note-file-icon
                              aria-hidden
                              className="inline-flex shrink-0 translate-y-px items-center text-ink-2"
                            >
                              <PixelIcon name="file" size={12} />
                            </span>
                          )}

                          <span
                            className={`truncate text-sm font-medium ${note.title ? "text-ink" : "text-ink-2"} ${isDone ? "line-through" : ""}`}
                          >
                            {note.title || t("untitled")}
                          </span>
                        </div>
                        <p
                          data-notes-list-description="note"
                          className={`min-h-0 min-w-0 flex-1 text-xs text-ink-2 ${
                            view === "cards"
                              ? "line-clamp-3"
                              : masonry
                                ? "line-clamp-10 whitespace-pre-line"
                                : "line-clamp-1"
                          }`}
                        >
                          {(masonry ? excerpt(note.content_md) : snippet(note.content_md)) || "—"}
                        </p>
                        <div
                          data-note-information
                          className="flex shrink-0 items-center gap-2 text-3xs text-ink-2"
                        >
                          <span className="flex-1" />
                          {note.folder && (
                            <span
                              className={`items-center gap-1 ${view === "list" ? "hidden lg:inline-flex" : "inline-flex"}`}
                            >
                              <PixelIcon name="project" size={12} />
                              {note.folder}
                            </span>
                          )}
                          <span className={view === "list" ? "max-sm:hidden" : ""}>
                            {timeAgoShort(note.updated_at)}
                          </span>

                          <span aria-hidden className="w-7 shrink-0" />
                        </div>
                      </button>

                      <button
                        type="button"
                        data-note-more
                        aria-label={t("noteActions", { name: note.title || t("untitled") })}
                        onClick={(event) => {
                          event.stopPropagation();
                          const r = event.currentTarget.getBoundingClientRect();
                          setMenu({
                            x: Math.round(r.left),
                            y: Math.round(r.bottom + 4),
                            note,
                          });
                        }}
                        className={`absolute right-1 grid size-8 place-items-center rounded-corner-sm text-ink-2 hover:bg-spot hover:text-ink ${
                          tiled ? "bottom-1" : "top-1/2 -translate-y-1/2"
                        }`}
                      >
                        <PixelIcon name="more" size={14} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
      {filterOpen && filterAnchor && (
        <MaterialFilterPopout
          anchor={filterAnchor}
          value={materialFilter}
          options={NOTE_FILTERS}
          surface="notes"
          onPick={(option) => {
            pickMaterialFilter(option);
            setFilterOpen(false);
          }}
          onClose={() => setFilterOpen(false)}
        />
      )}
      {sortOpen && sortAnchor && (
        <SortPopout
          anchor={sortAnchor}
          label={ta("sortBy")}
          value={sort.key as (typeof SORTS)[number]["key"]}
          direction={sort.dir}
          options={SORTS.map((option) => ({
            key: option.key,
            label: t(option.msg),
          }))}
          directions={directionChoices}
          onPickKey={selectSortKey}
          onPickDirection={setSortDirection}
          onClose={() => setSortOpen(false)}
          hook={{ "data-notes-sort-panel": "" }}
        />
      )}
      {folderPick && (
        <FolderPicker
          x={folderPick.x}
          y={folderPick.y}
          noteId={folderPick.note.id}
          currentFolder={folderPick.note.folder}
          onClose={() => setFolderPick(null)}
        />
      )}
      {menu && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          items={cardMenuItems(menu.note)}
          onClose={() => setMenu(null)}
        />
      )}
      {deckMenu && (
        <ContextMenu
          x={deckMenu.x}
          y={deckMenu.y}
          items={[
            {
              key: "delete-project",
              label: t("deleteProject"),
              onSelect: () =>
                setDeleteAsk({
                  folder: deckMenu.folder,
                  count: deckMenu.count,
                }),
            },
          ]}
          onClose={() => setDeckMenu(null)}
        />
      )}
      {deleteAsk && (
        <ProjectDeleteWarning
          folder={deleteAsk.folder}
          count={deleteAsk.count}
          onCancel={() => setDeleteAsk(null)}
          onConfirm={() => {
            const folder = deleteAsk.folder;
            setDeleteAsk(null);
            void deleteFolder(folder)
              .then(() => {
                setActiveFolder((cur) => (cur === folder ? null : cur));
                return refresh();
              })
              .catch((err) => console.warn("[project] not deleted:", err));
          }}
        />
      )}
    </TabPage>
  );
  return (
    <div data-notes-pages className="contents">
      {page}
      <NotesMindPage noteId={boxNoteId} onNoteId={setBoxNoteId} />
    </div>
  );
}
