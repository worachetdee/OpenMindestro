"use client";
import { isComposingKey } from "@/lib/keyboard";
import { useDialog } from "@/lib/useDialog";
import { createPortal } from "react-dom";
import { listCorpus } from "@/lib/corpus";
import { EV } from "@/lib/events";
import { tr, useLang, useT } from "@/lib/i18n";
import { useCorpus } from "@/lib/store";
import { snippet } from "@/lib/text";
import { applyTheme, type ThemeChoice } from "@/lib/theme";
import { COMMANDS, HIT_KINDS, PALETTE } from "@/locales/palette";
import { useRouter } from "@/lib/router";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { LAYER } from "@/lib/layers";
import { CHROME } from "@/locales/chrome";
import { LOCAL } from "@/locales/local";
import { APPS } from "@/locales/apps";
import { ACTIVATION } from "@/locales/activation";
import { CHAT } from "@/locales/chat";
import { SETTINGS_PAGES } from "@/lib/settings-registry";
import { useActiveApps } from "@/lib/apps";
import type { Msg } from "@/lib/i18n";
interface Hit {
  id: string;
  title: string;
  sub: string;
  kind: "text" | "go" | "do";
  run?: () => void;
}
export function SearchPalette() {
  const t = useT(PALETTE);
  const lang = useLang(),
    apps = useActiveApps();
  const { open: openNote, startDraft, notes } = useCorpus();
  const router = useRouter();
  const [open, setOpen] = useState(false),
    [query, setQuery] = useState(""),
    [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const close = useCallback(() => {
    setOpen(false);
    setQuery("");
    setActiveIndex(0);
  }, []);
  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener(EV.search, show);
    return () => window.removeEventListener(EV.search, show);
  }, []);
  const dialog = useRef<HTMLDivElement>(null);
  useDialog(dialog, close, { level: LAYER.search, enabled: open });
  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
  }, [open]);
  const commands = useMemo(() => {
    const actions: (Hit & {
      keywords: string;
    })[] = [];
    const add = (id: string, name: Msg, run: () => void, terms = "", sub = "") =>
      actions.push({
        id,
        title: tr(name, lang),
        kind: id.startsWith("go-") ? "go" : "do",
        sub,
        keywords: [terms, ...Object.values(name)].join(" "),
        run,
      });
    const event = (key: string) => () => window.dispatchEvent(new CustomEvent(key));
    const go = (path: string) => () => router.push(path);
    add(
      "do-new-note",
      COMMANDS["do-new-note"]!,
      () => {
        startDraft();
        router.push("/write");
      },
      "write create draft",
    );
    for (const key of ["notes", "mind", "chat", "settings"]) {
      if (key === "chat" && !apps.includes("chat")) continue;
      add("go-" + key, COMMANDS["go-" + key]!, go("/" + key));
    }
    if (apps.includes("tasks")) {
      add("go-tasks", APPS.tasks, go("/tasks"), "board");
      add("go-goals", LOCAL.goals, go("/goals"));
      add("do-task", CHROME.newTask, event(EV.quickTask), "quick task");
      add("do-goal", CHROME.newGoal, event(EV.quickGoal), "quick goal");
    }
    if (apps.includes("calendar")) add("go-calendar", APPS.calendar, go("/calendar"), "schedule");
    add("do-review", LOCAL.review, event(EV.review), "organize duplicate links");
    add("do-sparks", LOCAL.sparks, event(EV.sparks), "pair connect");
    add("go-notifications", LOCAL.notifications, event(EV.bell), "reminders due");
    add("do-templates", LOCAL.templates, event(EV.templates));
    add("do-import", ACTIVATION.importStep, event(EV.quickImport), "files folder");
    add("do-tour", LOCAL.tour, event(EV.tour), "tutorial");
    for (const page of SETTINGS_PAGES)
      add(
        "go-settings-" + page.id,
        page.label,
        go("/settings/" + page.id),
        page.terms,
        tr(CHROME.settings, lang),
      );
    for (const theme of ["dark", "dim", "light"] as ThemeChoice[])
      add("do-theme-" + theme, COMMANDS["do-theme-" + theme]!, () => applyTheme(theme));
    return actions;
  }, [apps, lang, router, startDraft]);
  const terms = useMemo(
    () => query.trim().normalize("NFKC").toLowerCase().split(/\s+/u).filter(Boolean).slice(0, 16),
    [query],
  );
  const text = terms
    .filter((t) => !t.startsWith("#") && !t.startsWith("project:") && !t.startsWith("type:"))
    .join(" ");
  const [rank, setRank] = useState<{
    q: string;
    ids: Set<string>;
  }>({ q: "", ids: new Set() });
  useEffect(() => {
    if (!open || !text || !/[\p{L}\p{N}]/u.test(text)) return;
    let live = true;
    const timer = setTimeout(() => {
      void listCorpus(text)
        .then((found) => {
          if (live) setRank({ q: text, ids: new Set(found.map((n) => n.id)) });
        })
        .catch(() => {
          if (live) setRank({ q: text, ids: new Set() });
        });
    }, 60);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [open, text, notes]);
  const results = useMemo<Hit[]>(() => {
    if (!open) return [];
    if (!terms.length) return commands;
    const matched = commands.filter((c) =>
      terms.every((t) => (c.title + " " + c.keywords).toLowerCase().includes(t)),
    );
    const lead = matched.filter((c) => c.title.toLowerCase().startsWith(query.trim().toLowerCase()));
    const hits: Hit[] = [];
    const filter = terms.filter(
      (t) => t.startsWith("#") || t.startsWith("project:") || t.startsWith("type:"),
    );
    const words = text.split(" ");
    for (const n of notes) {
      if (
        !filter.every((item) =>
          item.startsWith("#")
            ? n.tags.some((tag) => tag.toLowerCase().startsWith(item.slice(1)))
            : item.startsWith("type:")
              ? item.slice(5) === (n.is_goal ? "goal" : n.kind)
              : n.folder?.toLowerCase().includes(item.slice(8)),
        )
      )
        continue;
      if (text && (rank.q !== text || !rank.ids.has(n.id))) {
        const body = [n.title, n.folder, n.content_md].join("\n").normalize("NFKC").toLowerCase();
        if (!words.every((t) => body.includes(t))) continue;
      }
      hits.push({
        id: n.id,
        title: n.title || tr(CHAT.untitled, lang),
        sub: [n.folder, snippet(n.content_md)].filter(Boolean).join(" · "),
        kind: "text",
      });
    }
    hits.sort(
      (a, b) =>
        Number(b.title.toLowerCase().startsWith(text)) - Number(a.title.toLowerCase().startsWith(text)),
    );
    return [...lead, ...hits.slice(0, 100), ...matched.filter((c) => !lead.includes(c))];
  }, [commands, terms, text, rank, notes, open, lang, query]);
  useEffect(() => {
    setActiveIndex((i) => (i >= results.length ? 0 : i));
  }, [results.length]);
  useEffect(() => {
    itemRefs.current[activeIndex]?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);
  const choose = useCallback(
    (hit: Hit | undefined) => {
      if (!hit) return;
      if (hit.run) {
        const run = hit.run;
        requestAnimationFrame(() => run());
        close();
        return;
      }
      openNote(hit.id);
      router.push("/write");
      close();
    },
    [openNote, router, close],
  );
  const onInputKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (isComposingKey(event.nativeEvent)) return;
    if (event.key === "Escape") {
      event.preventDefault();
      close();
      return;
    }
    if (results.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((i) => (i + 1) % results.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((i) => (i - 1 + results.length) % results.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      choose(results[activeIndex]);
    }
  };
  if (!open) return null;
  return createPortal(
    <div
      className="motion-fade fixed inset-0 z-search flex items-start justify-center scrim px-4 pt-[12vh]"
      onMouseDown={close}
      data-search-overlay
    >
      <div
        role="dialog"
        ref={dialog}
        tabIndex={-1}
        aria-modal="true"
        aria-label={t("ariaSearch")}
        className="motion-pop flex max-h-[70vh] w-full max-w-xl flex-col overflow-hidden rounded-corner border border-line-strong bg-surface"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="border-b border-line px-3">
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => {
              setActiveIndex(0);
              setQuery(event.target.value);
            }}
            onKeyDown={onInputKeyDown}
            placeholder={t("placeholder")}
            aria-label={t("ariaSearch")}
            data-search-palette
            data-dialog-initial-focus
            role="combobox"
            aria-expanded="true"
            aria-autocomplete="list"
            aria-controls="om-results"
            aria-activedescendant={results[activeIndex] ? "om-result-" + activeIndex : undefined}
            className="w-full bg-transparent py-2.5 text-sm text-ink outline-none placeholder:text-ink-2"
          />
        </div>

        <div
          id="om-results"
          role="listbox"
          aria-label={t("ariaSearch")}
          className="min-h-0 flex-1 overflow-y-auto p-1"
        >
          {results.length === 0 ? (
            <p className="px-2 py-2 text-xs text-ink-2">{t("nothingFound")}</p>
          ) : (
            results.map((hit, index) => (
              <button
                key={`${hit.kind}-${hit.id}`}
                type="button"
                ref={(node) => {
                  itemRefs.current[index] = node;
                }}
                onClick={() => choose(hit)}
                onMouseMove={() => setActiveIndex(index)}
                data-search-result={hit.id}
                id={"om-result-" + index}
                role="option"
                aria-selected={activeIndex === index}
                data-search-command={hit.run ? hit.id : undefined}
                className={`flex w-full items-baseline gap-2 rounded-corner-sm px-2 py-1.5 text-left text-ink ${index === activeIndex ? "bg-spot" : ""}`}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm">{hit.title}</span>

                  {hit.sub && <span className="block truncate text-2xs text-ink-2">{hit.sub}</span>}
                </span>

                <span className="shrink-0 text-3xs uppercase tracking-[0.08em] text-ink-2">
                  {tr(HIT_KINDS[hit.kind] ?? { en: hit.kind }, lang)}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
