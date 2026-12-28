"use client";
import { useLayoutEffect, useRef, useState, type ComponentPropsWithoutRef } from "react";
import { Button } from "./ui/Button";
import { Dialog } from "./ui/Dialog";
import { FORM_CONTROL } from "./ui/FormField";
import { PixelIcon } from "./PixelIcon";
import { useT } from "@/lib/i18n";
import { isComposingKey } from "@/lib/keyboard";
import { newId } from "@/lib/id";
import {
  columnKey,
  columnTitle,
  validColumns,
  type TaskBoard,
  type TaskColumn,
} from "@/lib/task-board";
import { APPS } from "@/locales/apps";
import { TASK_BOARD } from "@/locales/task-board";
const presets = [
  ["project", ["doing", "review"]],
  ["plan", ["next", "today", "waiting"]],
  ["publish", ["writing", "editing", "scheduled"]],
] as const;
function fresh(title: string): TaskColumn {
  return { id: "lane-" + newId(), title: columnTitle(title) };
}
export function BoardRow({
  layout,
  ...props
}: ComponentPropsWithoutRef<"div"> & {
  layout: string | null;
}) {
  const row = useRef<HTMLDivElement>(null);
  const position = useRef(0);
  useLayoutEffect(() => {
    const list = row.current!;
    const panels = Array.from(list.children) as HTMLElement[];
    const stride = () => panels[1]!.offsetLeft - panels[0]!.offsetLeft;
    list.scrollLeft = Math.round(position.current) * stride();
    let leading: HTMLElement | undefined;
    let trailing: HTMLElement | undefined;
    function update() {
      const step = stride();
      if (step <= 0) return;
      position.current = Math.max(0, list.scrollLeft / step);
      const end = list.scrollWidth - list.clientWidth;
      const capacity = (list.clientWidth - panels[0]!.offsetWidth) / step;
      const first = list.scrollLeft > 1 ? panels[Math.ceil(position.current - 0.15)] : undefined;
      const last =
        list.scrollLeft < end - 1 ? panels[Math.floor(position.current + capacity + 0.04)] : undefined;
      if (leading !== first) {
        leading?.removeAttribute("data-board-previous");
        first?.setAttribute("data-board-previous", "");
        leading = first;
      }
      if (trailing !== last) {
        trailing?.removeAttribute("data-board-next");
        last?.setAttribute("data-board-next", "");
        trailing = last;
      }
    }
    const observer = new ResizeObserver(update);
    observer.observe(list);
    observer.observe(panels[0]!);
    list.addEventListener("scroll", update);
    update();
    return () => {
      observer.disconnect();
      list.removeEventListener("scroll", update);
      leading?.removeAttribute("data-board-previous");
      trailing?.removeAttribute("data-board-next");
    };
  }, [layout]);
  return <div {...props} ref={row} data-tasks-lanes />;
}
export function PageColumn({ forward = false }: { forward?: boolean }) {
  const t = useT(TASK_BOARD);
  const label = t(forward ? "nextColumn" : "previousColumn");
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      data-page-column={forward ? "next" : "previous"}
      className="size-7 shrink-0 items-center justify-center rounded-corner-sm text-ink-2 hover:bg-spot hover:text-ink"
      onClick={(event) => {
        const row = event.currentTarget.closest<HTMLElement>("[data-tasks-lanes]")!;
        const panels = Array.from(row.children) as HTMLElement[];
        const step = panels[1]!.offsetLeft - panels[0]!.offsetLeft;
        const index = row.scrollLeft / step;
        const next = forward ? Math.floor(index + 0.01) + 1 : Math.ceil(index - 0.01) - 1;
        row.scrollTo({
          left: next * step,
          behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
        });
        if (event.detail === 0)
          panels[next]
            ?.querySelector<HTMLElement>("[data-column-scroll]")
            ?.focus({ preventScroll: true });
      }}
    >
      <PixelIcon name={forward ? "chevronRight" : "chevronLeft"} size={14} />
    </button>
  );
}
export function TaskColumns({
  board,
  save,
  busy,
  failed,
  close,
}: {
  board: TaskBoard;
  save: (before: TaskBoard, next: TaskColumn[]) => Promise<boolean>;
  busy: boolean;
  failed: boolean;
  close: () => void;
}) {
  const t = useT(TASK_BOARD);
  const app = useT(APPS);
  const [before] = useState(board);
  const [draft, setDraft] = useState(before.columns);
  const [name, setName] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const reserved = [app("laneOpen"), app("laneDone")].map(columnKey);
  const pending = columnTitle(name);
  const all = pending ? [...draft, { id: "lane-new", title: pending }] : draft;
  const valid = validColumns(all) && !all.some((c) => reserved.includes(columnKey(c.title)));
  const stale = board.raw !== before.raw;
  const removed = before.columns.some((c) => !draft.some((item) => item.id === c.id));
  const changed =
    !!pending ||
    draft.length !== before.columns.length ||
    draft.some(
      (c, i) => before.columns[i]?.id !== c.id || before.columns[i]?.title !== columnTitle(c.title),
    );
  const add = () => {
    if (!valid || !pending || busy || stale) return;
    setDraft([...draft, fresh(pending)]);
    setName("");
    input.current?.focus();
  };
  const reorder = (at: number, by: number) => {
    const next = draft.slice();
    next.splice(at + by, 0, ...next.splice(at, 1));
    setDraft(next);
  };
  const apply = async () => {
    if (!valid || !changed || busy || stale) return;
    if (await save(before, pending ? [...draft, fresh(pending)] : draft)) close();
  };
  const error = stale ? t("stale") : !valid ? t("error") : failed ? t("failed") : null;
  return (
    <Dialog
      title={t("title")}
      closeLabel={app("close")}
      onClose={close}
      busy={busy}
      footer={
        <>
          {error && (
            <p className="w-full text-xs text-flag" role="alert">
              {error}
            </p>
          )}
          {!error && removed && (
            <p className="w-full text-xs text-ink-2" role="status">
              {t("keepTasks")}
            </p>
          )}
          <Button variant="quiet" size="regular" disabled={busy} onClick={close}>
            {t("cancel")}
          </Button>
          <Button
            variant="primary"
            size="regular"
            data-columns-save
            disabled={!valid || !changed || busy || stale}
            onClick={() => void apply()}
          >
            {t("save")}
          </Button>
        </>
      }
    >
      <div data-column-editor className="flex min-w-0 flex-col gap-4">
        <p className="text-sm leading-relaxed text-ink-2">{t("intro")}</p>
        <fieldset disabled={busy || stale} className="min-w-0 space-y-2">
          <div className="flex items-center gap-2 text-xs font-medium text-ink-2">
            <span className="size-2 rounded-full border border-ink-2" />
            {app("laneOpen")}
          </div>
          {draft.map((column, index) => {
            const args = { name: column.title || String(index + 1) };
            return (
              <div
                key={column.id}
                data-edit-column={column.id}
                className="flex min-w-0 items-center gap-1"
              >
                <input
                  aria-label={t("name") + " " + (index + 1)}
                  value={column.title}
                  onChange={(event) =>
                    setDraft(
                      draft.map((c) => (c.id !== column.id ? c : { ...c, title: event.target.value })),
                    )
                  }
                  className={FORM_CONTROL + " flex-1 rounded-corner-sm"}
                />
                <Button
                  icon="chevronUp"
                  iconOnly
                  aria-label={t("earlier", args)}
                  title={t("earlier", args)}
                  data-column-up
                  variant="quiet"
                  size="regular"
                  disabled={!index}
                  onClick={() => reorder(index, -1)}
                />
                <Button
                  icon="chevronDown"
                  iconOnly
                  aria-label={t("later", args)}
                  title={t("later", args)}
                  data-column-down
                  variant="quiet"
                  size="regular"
                  disabled={index === draft.length - 1}
                  onClick={() => reorder(index, 1)}
                />
                <Button
                  icon="close"
                  iconOnly
                  aria-label={t("remove", args)}
                  title={t("remove", args)}
                  data-column-remove
                  variant="quiet"
                  size="regular"
                  onClick={() => setDraft(draft.filter((c) => c.id !== column.id))}
                />
              </div>
            );
          })}
          <div className="flex items-center gap-1.5">
            <input
              ref={input}
              data-column-name
              aria-label={t("name")}
              placeholder={t("name")}
              value={name}
              onChange={(event) => setName(event.target.value)}
              className={FORM_CONTROL + " flex-1 rounded-corner-sm"}
              onKeyDown={(event) => {
                if (event.key !== "Enter" || isComposingKey(event.nativeEvent)) return;
                event.preventDefault();
                add();
              }}
            />
            <Button
              variant="secondary"
              size="regular"
              icon="write"
              data-column-add
              disabled={!valid || !pending}
              onClick={add}
            >
              {t("add")}
            </Button>
          </div>
          <div className="flex items-center gap-2 text-xs font-medium text-ink-2">
            <span className="size-2 rounded-full bg-ink-2" />
            {app("laneDone")}
          </div>
        </fieldset>
        <section className="border-t border-line pt-3">
          <h3 className="mb-1 text-xs font-medium text-ink-2">{t("templates")}</h3>
          {presets.map(([key, items]) => {
            const titles = items.map((item) => t(item));
            const missing = titles.filter(
              (label) => !all.some((c) => columnKey(c.title) === columnKey(label)),
            );
            return (
              <button
                type="button"
                key={key}
                data-column-template={key}
                className="flex min-h-11 w-full items-center gap-2 rounded-corner-sm px-2 py-2 text-left hover:bg-spot disabled:text-ink-2"
                disabled={busy || stale || !valid || !missing.length}
                onClick={() => setDraft([...draft, ...missing.map(fresh)])}
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{t(key)}</span>
                  <span className="block text-xs leading-relaxed text-ink-2">{titles.join(" → ")}</span>
                </span>
                {missing.length ? <PixelIcon name="write" size={14} /> : <span aria-hidden>✓</span>}
              </button>
            );
          })}
        </section>
      </div>
    </Dialog>
  );
}
export function MoveTaskColumn({
  title,
  lanes,
  current,
  onMove,
  onClose,
  busy,
  failed,
}: {
  title: string;
  lanes: {
    id: string;
    title: string;
  }[];
  current: string;
  onMove: (target: string) => Promise<boolean>;
  onClose: () => void;
  busy: boolean;
  failed: boolean;
}) {
  const t = useT(TASK_BOARD);
  const app = useT(APPS);
  return (
    <Dialog title={t("move")} closeLabel={app("close")} onClose={onClose} busy={busy} width="small">
      <p className="mb-3 line-clamp-2 break-words text-xs text-ink-2">{title}</p>
      <div data-move-columns className="flex flex-col gap-1">
        {lanes.map((lane) => (
          <button
            type="button"
            data-move-column={lane.id}
            key={lane.id}
            className="flex min-h-11 items-center gap-2 rounded-corner-sm px-2 py-2 text-left text-sm hover:bg-spot disabled:text-ink-2"
            disabled={busy || current === lane.id}
            onClick={async () => {
              if (await onMove(lane.id)) onClose();
            }}
          >
            <span className="min-w-0 flex-1 break-words">{lane.title}</span>
            {current === lane.id && <span aria-hidden>✓</span>}
          </button>
        ))}
      </div>
      {failed && (
        <p role="alert" className="text-xs text-flag">
          {t("failed")}
        </p>
      )}
    </Dialog>
  );
}
