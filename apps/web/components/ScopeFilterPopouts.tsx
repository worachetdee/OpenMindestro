"use client";
import { useMemo, useState } from "react";
import { PixelIcon } from "@/components/PixelIcon";
import { Popout } from "@/components/ui/Popout";
import type { FocusChoice, FocusScope } from "@/lib/focus";
import type { MindFilter } from "@/lib/mindview";
import { useT } from "@/lib/i18n";
import { BTN, MENU } from "@/lib/ui";
import { MIND } from "@/locales/mind";
type Surface = "mind" | "tasks" | "notes";
export function ScopePopout({
  anchor,
  expanded,
  scope,
  choices,
  onExpanded,
  onPick,
  onClose,
  surface,
}: {
  anchor:
    | DOMRect
    | {
        left: number;
        right: number;
        top: number;
        bottom: number;
      };
  expanded: boolean;
  scope: FocusScope | null;
  choices: FocusChoice[];
  onExpanded: () => void;
  onPick: (scope: FocusScope) => void;
  onClose: () => void;
  surface: Surface;
}) {
  const t = useT(MIND);
  const [query, setQuery] = useState("");
  const visible = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    if (!needle) return choices;
    return choices.filter((choice) => choice.folder?.toLocaleLowerCase().includes(needle) ?? false);
  }, [choices, query]);
  const tasks = surface === "tasks";
  return (
    <Popout
      anchor={anchor}
      align="left"
      side="bottom"
      width="w-56"
      onClose={onClose}
      hook={tasks ? { "data-tasks-scope-panel": "" } : { "data-focus-panel": "" }}
    >
      <div className={`${MENU.group} max-h-[60vh] overflow-y-auto [&>*]:shrink-0`}>
        <div className="flex h-8 items-center gap-1.5 px-2 text-ink-2">
          <PixelIcon name="search" size={12} />
          <input
            autoFocus
            type="search"
            {...(tasks ? { "data-tasks-scope-search": "" } : { "data-focus-search": "" })}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("focusSearch")}
            aria-label={t("focusSearch")}
            className="min-w-0 flex-1 bg-transparent text-xs text-ink outline-none placeholder:text-ink-2"
          />
          {query ? (
            <button
              type="button"
              aria-label={t("focusSearchClear")}
              onClick={() => setQuery("")}
              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-corner-sm text-ink-2 hover:bg-line hover:text-ink"
            >
              <PixelIcon name="close" size={9} />
            </button>
          ) : null}
        </div>
        <div className={MENU.separator} />
        <button
          type="button"
          {...(tasks ? { "data-tasks-scope-choice": "all" } : { "data-focus-expand": "" })}
          aria-pressed={expanded}
          onClick={onExpanded}
          title={t("focusExpandedTitle")}
          className={`${BTN.actionRow} flex items-center gap-2 text-xs ${expanded ? "bg-spot text-ink" : "text-ink-2 hover:text-ink"}`}
        >
          <span className="min-w-0 flex-1 truncate">{t("focusExpanded")}</span>
        </button>
        {choices.length === 0 && <p className="px-2 py-3 text-xs text-ink-2">{t("focusEmpty")}</p>}
        {choices.length > 0 && visible.length === 0 && (
          <p
            {...(tasks ? { "data-tasks-scope-search-empty": "" } : { "data-focus-search-empty": "" })}
            className="px-2 py-3 text-xs text-ink-2"
          >
            {t("focusSearchEmpty")}
          </p>
        )}
        {visible.map((choice) => {
          const on =
            !expanded &&
            scope !== null &&
            (choice.scope.kind === "loose"
              ? scope.kind === "loose"
              : scope.kind === "project" && scope.folder === choice.scope.folder);
          return (
            <button
              key={choice.folder ?? "@loose"}
              type="button"
              {...(tasks
                ? { "data-tasks-scope-choice": choice.folder ?? "loose" }
                : { "data-focus-choice": choice.folder ?? "loose" })}
              aria-pressed={on}
              onClick={() => onPick(choice.scope)}
              className={`${BTN.actionRow} flex items-center gap-2 text-xs ${on ? "bg-spot text-ink" : "text-ink-2 hover:text-ink"}`}
            >
              <span className="min-w-0 flex-1 truncate">{choice.folder ?? t("focusLoose")}</span>
              <span className="shrink-0 text-3xs text-ink-2">{choice.count}</span>
            </button>
          );
        })}
      </div>
    </Popout>
  );
}
export function MaterialFilterPopout<T extends MindFilter>({
  anchor,
  value,
  options,
  onPick,
  onClose,
  surface,
  extra,
}: {
  anchor:
    | DOMRect
    | {
        left: number;
        right: number;
        top: number;
        bottom: number;
      };
  value: T;
  options: readonly T[];
  onPick: (filter: T) => void;
  onClose: () => void;
  surface: Surface;
  extra?: React.ReactNode;
}) {
  const t = useT(MIND);
  const tasks = surface === "tasks";
  const notes = surface === "notes";
  const name = (filter: MindFilter) =>
    filter === "notes"
      ? t("filterNotes")
      : filter === "tasks"
        ? t("filterTasks")
        : filter === "goals"
          ? t("filterGoals")
          : t("filterAll");
  return (
    <Popout
      anchor={anchor}
      align="left"
      side="bottom"
      width={tasks ? "w-44" : "w-48"}
      onClose={onClose}
      hook={
        tasks
          ? { "data-tasks-filter-panel": "" }
          : notes
            ? { "data-notes-filter-panel": "" }
            : { "data-mind-filter-panel": "" }
      }
    >
      <div className={MENU.group}>
        {options.map((option) => {
          const on = value === option;
          return (
            <button
              key={option}
              type="button"
              {...(tasks
                ? { "data-tasks-filter-choice": option }
                : notes
                  ? { "data-notes-filter-choice": option }
                  : { "data-mind-filter-choice": option })}
              aria-pressed={on}
              onClick={() => onPick(option)}
              className={`${BTN.actionRow} flex items-center gap-2 text-xs ${on ? "bg-spot text-ink" : "text-ink-2 hover:text-ink"}`}
            >
              <span className="min-w-0 flex-1 truncate">{name(option)}</span>
            </button>
          );
        })}
        {extra}
      </div>
    </Popout>
  );
}
