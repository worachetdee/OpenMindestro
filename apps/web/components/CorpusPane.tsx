"use client";
import { usePathname, useRouter } from "@/lib/router";
import { useEffect, useMemo, useRef, useState } from "react";
import { ContextMenu, useNoteMenu } from "@/components/ContextMenu";
import { PixelIcon } from "@/components/PixelIcon";
import { WorkStatusTag, WorkTypeIcon } from "@/components/WorkIcon";
import { useCorpus } from "@/lib/store";
import { snippet } from "@/lib/text";
import { timeAgoShort } from "@/lib/time";
import { BTN, HIGHLIGHT, MENU, SCROLL } from "@/lib/ui";
import { listFolders, listTags, type CorpusNote } from "@/lib/corpus";
import { listRooms, roomMembers, type Room } from "@/lib/rooms";
import { togglePinnedNote, usePinnedNotes } from "@/lib/notepins";
import { requestNotesActivity } from "@/lib/notefilters";
import { projectRoot } from "@/lib/focus";
import { FolderPicker } from "@/components/FolderPicker";
import { POPUP_GAP } from "@/lib/popupgeometry";
import { Popout } from "@/components/ui/Popout";
import { useT } from "@/lib/i18n";
import { CHROME } from "@/locales/chrome";
import { NOTES } from "@/locales/notes";
import { useSidebarStyle } from "@/lib/sidebarstyle";
type ListTab = "recents" | "projects" | "tasks";
const RECENT_MAX = 10;
function Row({
  note,
  active,
  showTimestamp,
  detailed,
  onOpen,
  onContext,
}: {
  note: CorpusNote;
  active: boolean;
  showTimestamp: boolean;
  detailed: boolean;
  onOpen: () => void;
  onContext: (x: number, y: number) => void;
}) {
  const tn = useT(NOTES);
  const isTask = note.kind === "task";
  const isDone = note.task_status === "done";
  const preview = detailed ? snippet(note.content_md) : "";
  const typeIconSize = detailed ? 11 : 14;
  return (
    <div
      className={`${HIGHLIGHT.slot} relative`}
      data-sidebar-note-row
      data-note-anchor={note.id}
      data-note-kind={note.kind}
      data-sidebar-row-style={detailed ? "detailed" : "single"}
    >
      <button
        type="button"
        onClick={onOpen}
        onContextMenu={(event) => {
          event.preventDefault();
          onContext(event.clientX, event.clientY);
        }}
        data-title={note.title}
        className={`${detailed ? "my-0.5 py-2" : "my-px py-1.5"} block w-full rounded-corner px-2 text-left ${HIGHLIGHT.row(active)}`}
      >
        <div>
          <div>
            <div data-sidebar-row-line className="flex items-center gap-1.5">
              {!isTask && (
                <span
                  data-note-file-icon
                  aria-hidden
                  className="inline-flex shrink-0 translate-y-px items-center gap-1 text-3xs text-ink-2"
                >
                  <PixelIcon name="file" size={typeIconSize} />
                  <span data-sidebar-type-label>{tn("noteTag")}</span>
                </span>
              )}
              {isTask && (
                <span
                  data-work-tag={note.is_goal === 1 ? "goal" : "task"}
                  className="inline-flex shrink-0 translate-y-px items-center gap-1 text-3xs text-ink-2"
                >
                  <WorkTypeIcon goal={note.is_goal === 1} size={typeIconSize} />
                  <span data-sidebar-type-label>{tn(note.is_goal === 1 ? "goalTag" : "taskTag")}</span>
                </span>
              )}

              <span
                data-sidebar-row-name
                className={`truncate text-sm ${note.title ? "text-ink" : "text-ink-2"} ${isDone ? "line-through" : ""}`}
              >
                {note.title || tn("untitled")}
              </span>

              <span
                data-sidebar-row-metadata
                className="ml-auto inline-flex shrink-0 items-center gap-1.5 transition-[margin] duration-150 motion-reduce:transition-none"
              >
                {isTask && <WorkStatusTag noteId={note.id} status={note.task_status} size={10} />}
                {showTimestamp && (
                  <span data-note-time className="shrink-0 text-2xs text-ink-2">
                    {timeAgoShort(note.updated_at)}
                  </span>
                )}
              </span>
            </div>
            {detailed && preview ? (
              <p data-sidebar-row-detail className="mt-0.5 truncate text-xs text-ink-2">
                {preview}
              </p>
            ) : null}
          </div>
        </div>
      </button>
      <button
        type="button"
        data-note-more
        aria-label={note.title}
        onClick={(event) => {
          event.stopPropagation();
          const r = event.currentTarget.getBoundingClientRect();
          onContext(Math.round(r.left), Math.round(r.bottom + POPUP_GAP));
        }}
        className={`absolute right-1 ${detailed ? "top-2" : "top-1.5"} rounded-corner-sm bg-spot p-1 text-ink-2 transition-opacity duration-150 hover:text-ink motion-reduce:transition-none`}
      >
        <PixelIcon name="more" size={14} />
      </button>
    </div>
  );
}
export function CorpusPane({
  onNavigate,
  onOpenNote,
}: {
  onNavigate?: () => void;
  onOpenNote?: (id: string) => void;
} = {}) {
  const tc = useT(CHROME);
  const tn = useT(NOTES);
  const sidebarStyle = useSidebarStyle();
  const { ready, dbError, notes, activeId, version, open, reportReadError } = useCorpus();
  const [menu, setMenu] = useState<{
    x: number;
    y: number;
    note: CorpusNote;
  } | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const [hasMoreBelow, setHasMoreBelow] = useState(false);
  const shelfScrollRef = useRef<HTMLDivElement>(null);
  const shelfContentRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const scroller = shelfScrollRef.current;
    const content = shelfContentRef.current;
    if (!scroller || !content) return;
    const read = () => {
      setScrolled(scroller.scrollTop > 1);
      setHasMoreBelow(scroller.scrollTop + scroller.clientHeight < scroller.scrollHeight - 1);
    };
    read();
    const observer = new ResizeObserver(read);
    observer.observe(scroller);
    observer.observe(content);
    return () => observer.disconnect();
  }, []);
  const router = useRouter();
  const pathname = usePathname();
  const openNote = (id: string) => {
    if (onOpenNote) {
      onOpenNote(id);
      return;
    }
    open(id);
    onNavigate?.();
    if (pathname !== "/write") router.push("/write");
  };
  const [tags, setTags] = useState<
    {
      tag: string;
      count: number;
    }[]
  >([]);
  const [activeTags, setActiveTags] = useState<string[]>([]);
  const [folders, setFolders] = useState<
    {
      folder: string;
      count: number;
    }[]
  >([]);
  const [activeFolder, setActiveFolder] = useState<string | null>(null);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [activeRoom, setActiveRoom] = useState<Room | null>(null);
  const [roomIds, setRoomIds] = useState<Set<string> | null>(null);
  const [listTab, setListTab] = useState<ListTab>("recents");
  const [listMenuOpen, setListMenuOpen] = useState(false);
  const [openBranches, setOpenBranches] = useState<Set<string>>(new Set());
  useEffect(() => {
    try {
      const storedTab = localStorage.getItem("om-list-tab");
      if (storedTab === "projects" || storedTab === "tasks") setListTab(storedTab);
      const raw = localStorage.getItem("om-branch-open");
      if (raw) setOpenBranches(new Set(JSON.parse(raw) as string[]));
    } catch {}
  }, []);
  const pickListTab = (tab: ListTab) => {
    setListTab(tab);
    setListMenuOpen(false);
    try {
      if (tab === "recents") localStorage.removeItem("om-list-tab");
      else localStorage.setItem("om-list-tab", tab);
    } catch {}
  };
  useEffect(() => {
    if (!ready) return;
    let dead = false;
    void Promise.all([listTags(), listFolders(), listRooms()])
      .then(([t, f, r]) => {
        if (dead) return;
        setTags(t);
        setFolders(f);
        setRooms(r.filter((room) => room.count > 0));
      })
      .catch((error) => {
        if (!dead) reportReadError(error);
      });
    return () => {
      dead = true;
    };
  }, [ready, version, reportReadError]);
  const toggleTag = (tag: string) =>
    setActiveTags((current) =>
      current.includes(tag) ? current.filter((t) => t !== tag) : [...current, tag],
    );
  const pinnedIds = usePinnedNotes();
  const [folderPick, setFolderPick] = useState<{
    x: number;
    y: number;
    note: CorpusNote;
  } | null>(null);
  const rowMenuItems = useNoteMenu(openNote, {
    pinnedIds,
    onTogglePin: (id) => void togglePinnedNote(id),
    onMove: (note) => {
      if (menu) setFolderPick({ x: menu.x, y: menu.y, note });
    },
  });
  const filtered = useMemo(() => {
    let rows = notes;
    if (listTab === "tasks") rows = rows.filter((n) => n.kind === "task");
    if (activeTags.length > 0) rows = rows.filter((n) => activeTags.every((t) => n.tags.includes(t)));
    if (activeFolder)
      rows = rows.filter(
        (n) => n.folder === activeFolder || (n.folder?.startsWith(activeFolder + "/") ?? false),
      );
    if (activeRoom && roomIds) rows = rows.filter((n) => roomIds.has(n.id));
    return rows;
  }, [notes, listTab, activeTags, activeFolder, activeRoom, roomIds]);
  const pinnedRows = useMemo(
    () => notes.filter((note) => pinnedIds.includes(note.id)),
    [notes, pinnedIds],
  );
  const shelfRows = useMemo(
    () => filtered.filter((note) => !pinnedIds.includes(note.id)),
    [filtered, pinnedIds],
  );
  const [filtersOpen, setFiltersOpen] = useState(false);
  const listToggleRef = useRef<HTMLButtonElement>(null);
  const [listAnchor, setListAnchor] = useState<DOMRect | null>(null);
  const [filterAnchor, setFilterAnchor] = useState<DOMRect | null>(null);
  const toggleBranch = (key: string) =>
    setOpenBranches((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      try {
        localStorage.setItem("om-branch-open", JSON.stringify([...next]));
      } catch {}
      return next;
    });
  const branches = useMemo(() => {
    if (listTab !== "projects") return [];
    const roots = new Map<string, CorpusNote[]>();
    for (const n of shelfRows) {
      const root = n.folder ? projectRoot(n.folder) : "";
      const list = roots.get(root);
      if (list) list.push(n);
      else roots.set(root, [n]);
    }
    for (const { folder } of folders) {
      const root = projectRoot(folder);
      if (!roots.has(root)) roots.set(root, []);
    }
    const loose = roots.get("") ?? null;
    roots.delete("");
    const named = [...roots.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    if (loose && loose.length > 0) named.push(["", loose]);
    return named;
  }, [listTab, shelfRows, folders]);
  const pickRoom = (room: Room | null) => {
    setActiveRoom(room);
    if (!room) {
      setRoomIds(null);
      return;
    }
    void roomMembers(room.id).then(setRoomIds);
  };
  const activeFilterCount = (activeFolder ? 1 : 0) + (activeRoom ? 1 : 0) + activeTags.length;
  const filtersAvailable =
    folders.length > 0 || rooms.length > 0 || tags.length > 0 || activeFilterCount > 0;
  const listTabLabel =
    listTab === "recents"
      ? tc("recents")
      : listTab === "projects"
        ? tn("listProjects")
        : tn("listTask");
  const listTabCount =
    listTab === "recents"
      ? Math.min(shelfRows.length, RECENT_MAX)
      : listTab === "projects"
        ? branches.length
        : shelfRows.length;
  const noteRow = (note: CorpusNote, showTimestamp = false) => (
    <Row
      key={note.id}
      note={note}
      showTimestamp={showTimestamp}
      detailed={sidebarStyle === "detailed"}
      active={(pathname === "/write" || pathname === "/") && note.id === activeId}
      onOpen={() => openNote(note.id)}
      onContext={(x, y) => setMenu({ x, y, note })}
    />
  );
  return (
    <aside className="flex h-full min-h-0 w-full flex-col bg-surface">
      {dbError && (
        <p className="mx-4 mt-2 rounded-corner-sm border border-flag px-2 py-1 text-2xs text-flag">
          {dbError}
        </p>
      )}

      <div data-corpus-shelf-viewport className="relative isolate min-h-0 flex-1">
        <div
          data-corpus-shelf-scroll
          ref={shelfScrollRef}
          className="h-full overflow-y-auto overscroll-contain"
          onScroll={(event) => {
            const scroller = event.currentTarget;
            setScrolled(scroller.scrollTop > 1);
            setHasMoreBelow(scroller.scrollTop + scroller.clientHeight < scroller.scrollHeight - 1);
            setListMenuOpen(false);
            setFiltersOpen(false);
          }}
        >
          <div data-corpus-shelf-content ref={shelfContentRef}>
            {pinnedRows.length > 0 && (
              <section data-sidebar-pinned-section className="shrink-0 px-2 pb-2 pt-2">
                <div
                  data-sidebar-section-heading="pinned"
                  className="flex h-7 items-center px-2 text-2xs font-medium text-ink-2"
                >
                  <span data-sidebar-section-label>{tc("pinned")}</span>
                </div>
                <div className={HIGHLIGHT.group}>{pinnedRows.map((note) => noteRow(note))}</div>
              </section>
            )}

            <div
              className={`relative z-20 pb-0.5 pl-2 pr-2 ${pinnedRows.length > 0 ? "pt-1" : "pt-2"}`}
            >
              <div className="flex items-center gap-2">
                <button
                  ref={listToggleRef}
                  type="button"
                  data-list-view-toggle
                  aria-haspopup="menu"
                  aria-expanded={listMenuOpen}
                  aria-controls="corpus-list-view-menu"
                  onClick={() => {
                    const next = !listMenuOpen;
                    if (next) {
                      const rect = listToggleRef.current?.getBoundingClientRect();
                      if (rect) setListAnchor(rect);
                    }
                    setListMenuOpen(next);
                    setFiltersOpen(false);
                  }}
                  className={`${HIGHLIGHT.motion} flex h-9 items-center gap-1.5 rounded-corner px-2 text-2xs font-medium md:h-7 ${
                    listMenuOpen ? "bg-spot text-ink" : "text-ink-2 hover:bg-spot hover:text-ink"
                  }`}
                >
                  <span className="inline-flex items-baseline gap-1.5">
                    <span data-list-view-label>{listTabLabel}</span>
                    {listTab !== "recents" && (
                      <span data-list-view-count className="text-3xs font-normal">
                        {listTabCount}
                      </span>
                    )}
                  </span>
                  <PixelIcon name="chevronDown" size={11} />
                </button>
                <span className="flex-1" />
                {filtersAvailable && (
                  <button
                    type="button"
                    data-filter-toggle
                    aria-pressed={filtersOpen}
                    aria-expanded={filtersOpen}
                    aria-controls="corpus-filter-popover"
                    aria-label={tn("filters")}
                    onClick={(event) => {
                      const next = !filtersOpen;
                      if (next) {
                        setFilterAnchor(event.currentTarget.getBoundingClientRect());
                      }
                      setFiltersOpen(next);
                      setListMenuOpen(false);
                    }}
                    title={
                      activeFilterCount > 0
                        ? tn("filtersActive", { n: activeFilterCount })
                        : tn("filters")
                    }
                    className={`${HIGHLIGHT.motion} flex h-9 w-9 shrink-0 items-center justify-center md:h-7 md:w-7 ${
                      filtersOpen ? "bg-spot text-ink" : "text-ink-2 hover:bg-spot hover:text-ink"
                    }`}
                  >
                    <PixelIcon name="filter" />
                  </button>
                )}
              </div>
              {listMenuOpen && listAnchor && (
                <Popout
                  anchor={listAnchor}
                  align="left"
                  width="w-36"
                  onClose={() => setListMenuOpen(false)}
                  hook={{
                    id: "corpus-list-view-menu",
                    "data-list-view-menu": "",
                    role: "menu",
                    "aria-label": listTabLabel,
                  }}
                >
                  <div className={MENU.group}>
                    {(["recents", "projects", "tasks"] as const).map((tab) => {
                      const label =
                        tab === "recents"
                          ? tc("recents")
                          : tab === "projects"
                            ? tn("listProjects")
                            : tn("listTask");
                      const icon =
                        tab === "recents" ? "history" : tab === "projects" ? "project" : "task";
                      return (
                        <button
                          key={tab}
                          type="button"
                          role="menuitemradio"
                          data-list-tab={tab}
                          aria-checked={listTab === tab}
                          onClick={() => pickListTab(tab)}
                          className={`${BTN.actionRow} flex min-h-9 items-center gap-2 text-xs md:min-h-0 ${listTab === tab ? "bg-spot text-ink" : "text-ink-2"}`}
                        >
                          <PixelIcon name={icon} size={13} />
                          <span>{label}</span>
                        </button>
                      );
                    })}
                  </div>
                </Popout>
              )}

              {filtersOpen && filterAnchor && (
                <Popout
                  anchor={filterAnchor}
                  align="left"
                  width="w-64"
                  onClose={() => setFiltersOpen(false)}
                  hook={{
                    id: "corpus-filter-popover",
                    "data-filter-popover": "",
                    role: "dialog",
                    "aria-label": tn("filters"),
                  }}
                >
                  <div
                    className={`${MENU.group} max-h-[min(24rem,calc(100vh-8rem))] overflow-y-auto [&>*]:shrink-0`}
                  >
                    {folders.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 px-1 py-1">
                        <button
                          type="button"
                          data-folder-chip="__all"
                          onClick={() => setActiveFolder(null)}
                          className={`${BTN.pill(activeFolder === null)} px-1.5 py-0.5 text-xs`}
                        >
                          {tn("all")}
                        </button>
                        {folders.map(({ folder, count }) => (
                          <button
                            key={folder}
                            type="button"
                            data-folder-chip={folder}
                            onClick={() =>
                              setActiveFolder((current) => (current === folder ? null : folder))
                            }
                            className={`${BTN.pill(activeFolder === folder)} px-1.5 py-0.5 text-xs`}
                          >
                            {folder} ({count})
                          </button>
                        ))}
                      </div>
                    )}
                    {rooms.length > 0 && folders.length > 0 && (
                      <div data-filter-separator className={MENU.separator} />
                    )}
                    {rooms.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 px-1 py-1">
                        <span className="text-2xs text-ink-2">{tn("rooms")}</span>
                        {rooms.map((room) => (
                          <button
                            key={room.id}
                            type="button"
                            data-room-chip={room.name}
                            aria-pressed={activeRoom?.id === room.id}
                            onClick={() => pickRoom(activeRoom?.id === room.id ? null : room)}
                            className={`${BTN.pill(activeRoom?.id === room.id)} px-1.5 py-0.5 text-xs`}
                          >
                            {room.name} ({room.count})
                          </button>
                        ))}
                      </div>
                    )}
                    {tags.length > 0 && (folders.length > 0 || rooms.length > 0) && (
                      <div data-filter-separator className={MENU.separator} />
                    )}
                    {tags.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 px-1 py-1">
                        {tags.map(({ tag, count }) => {
                          const on = activeTags.includes(tag);
                          return (
                            <button
                              key={tag}
                              type="button"
                              data-tag-chip={tag}
                              aria-pressed={on}
                              onClick={() => toggleTag(tag)}
                              className={`${BTN.pill(on)} px-1.5 py-0.5 text-xs`}
                            >
                              #{tag} ({count})
                            </button>
                          );
                        })}
                        {activeTags.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setActiveTags([])}
                            className={`${BTN.quiet} px-1 text-xs`}
                          >
                            {tn("clear")}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </Popout>
              )}
              {!filtersOpen && activeFilterCount > 0 && (
                <div className="motion-fade mt-2 flex flex-wrap items-center gap-1.5">
                  {activeFolder && (
                    <button
                      type="button"
                      data-folder-chip={activeFolder}
                      onClick={() => setActiveFolder(null)}
                      title={tn("clearFolder")}
                      className={`${BTN.pill(true)} px-1.5 py-0.5 text-xs`}
                    >
                      {activeFolder} ✕
                    </button>
                  )}
                  {activeRoom && (
                    <button
                      type="button"
                      data-room-chip={activeRoom.name}
                      onClick={() => pickRoom(null)}
                      title={tn("clearRoom")}
                      className={`${BTN.pill(true)} px-1.5 py-0.5 text-xs`}
                    >
                      {activeRoom.name} ✕
                    </button>
                  )}
                  {activeTags.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      data-tag-chip={tag}
                      onClick={() => toggleTag(tag)}
                      title={tn("clearTag")}
                      className={`${BTN.pill(true)} px-1.5 py-0.5 text-xs`}
                    >
                      #{tag} ✕
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className={`${HIGHLIGHT.group} px-2`}>
              {!ready && !dbError && <p className="px-3 py-4 text-xs text-ink-2">{tn("opening")}</p>}
              {ready && filtered.length === 0 && (listTab === "recents" || branches.length === 0) && (
                <p className="px-3 py-4 text-xs text-ink-2">
                  {activeTags.length > 0
                    ? tn("nothingMatches")
                    : listTab === "tasks"
                      ? tn("noTasksYet")
                      : tn("emptyWriteFirst")}
                </p>
              )}

              {listTab === "recents" && (
                <section data-sidebar-recent-section className={HIGHLIGHT.group}>
                  {shelfRows.slice(0, RECENT_MAX).map((note) => noteRow(note, true))}
                </section>
              )}
              {listTab === "recents" && ready && shelfRows.length > RECENT_MAX && (
                <button
                  type="button"
                  data-show-all
                  onClick={() => {
                    requestNotesActivity("recent");
                    router.push("/notes");
                  }}
                  className={`${HIGHLIGHT.motion} my-px flex h-8 w-full items-center rounded-corner px-2 text-left text-xs text-ink-2 hover:bg-spot hover:text-ink`}
                >
                  <span data-show-all-label>{tc("showAll")}</span>
                </button>
              )}
              {listTab === "tasks" && shelfRows.map((note) => noteRow(note))}
              {listTab === "projects" &&
                branches.map(([root, rows]) => {
                  const key = root || "@loose";
                  const isOpen = openBranches.has(key);
                  return (
                    <div key={key}>
                      <button
                        type="button"
                        data-branch={key}
                        aria-expanded={isOpen}
                        onClick={() => toggleBranch(key)}
                        className={`${HIGHLIGHT.motion} flex w-full items-center gap-1.5 px-3 py-1.5 text-left text-xs text-ink-2 hover:bg-spot hover:text-ink`}
                      >
                        <span aria-hidden className="w-3.5">
                          <PixelIcon name={isOpen ? "chevronDown" : "chevronRight"} size={13} />
                        </span>
                        <span className="min-w-0 flex-1 truncate text-ink">
                          {root || tn("listLoose")}
                        </span>
                        <span>{rows.length}</span>
                      </button>
                      {isOpen && (
                        <div className={`${HIGHLIGHT.group} pl-4`}>
                          {rows.map((note) => noteRow(note))}
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>
          </div>
        </div>

        <div
          aria-hidden
          data-corpus-shelf-fade="top"
          className={`${SCROLL.edgeTop} ${scrolled ? "opacity-100" : "opacity-0"}`}
        />
        <div
          aria-hidden
          data-corpus-shelf-fade="bottom"
          className={`${SCROLL.edgeBottom} ${hasMoreBelow ? "opacity-100" : "opacity-0"}`}
        />
      </div>

      {folderPick && (
        <FolderPicker
          anchor={{ left: folderPick.x, right: folderPick.x, bottom: folderPick.y }}
          noteId={folderPick.note.id}
          currentFolder={folderPick.note.folder}
          onClose={() => setFolderPick(null)}
        />
      )}
      {menu && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          items={rowMenuItems(menu.note)}
          onClose={() => setMenu(null)}
        />
      )}
    </aside>
  );
}
