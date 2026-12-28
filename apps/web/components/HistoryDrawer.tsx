"use client";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { listRevisions, type RevisionRow } from "@/lib/corpus";
import { countWords } from "@/lib/text";
import { timeAgo } from "@/lib/time";
import { DRAWER } from "@/lib/ui";
import { useIsDesktop } from "@/lib/useIsDesktop";
import { useSheetLife } from "@/lib/useSheetLife";
import { useDialog } from "@/lib/useDialog";
import { topOverlay } from "@/lib/overlaystack";
import { useTwoStep } from "@/lib/useTwoStep";
import { useT } from "@/lib/i18n";
import { HISTORY } from "@/locales/history";
import { LAYER } from "@/lib/layers";
const CAUSE_KEY: Record<string, "autosave" | "manual" | "restorePoint"> = {
  autosave: "autosave",
  manual: "manual",
  restore: "restorePoint",
};
interface HistoryDrawerProps {
  noteId: string;
  onRestore: (title: string, md: string) => void;
  onClose: () => void;
  variant?: "overlay" | "pane";
}
export function HistoryDrawer({ noteId, onRestore, onClose, variant = "overlay" }: HistoryDrawerProps) {
  const th = useT(HISTORY);
  const isDesktop = useIsDesktop();
  const sheet = useSheetLife(onClose);
  const closeDrawer = variant === "pane" ? onClose : sheet.requestClose;
  const [failed, setFailed] = useState(false);
  const [revisions, setRevisions] = useState<RevisionRow[] | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const drawerRef = useRef<HTMLElement>(null);
  useEffect(() => {
    let dead = false;
    listRevisions(noteId)
      .then((rows) => {
        if (!dead) setRevisions(rows);
      })
      .catch(() => {
        if (!dead) setFailed(true);
      });
    return () => {
      dead = true;
    };
  }, [noteId]);
  useEffect(() => {
    if (variant !== "pane") return;
    const opener = document.activeElement as HTMLElement | null;
    drawerRef.current?.focus();
    return () => opener?.focus?.();
  }, [variant]);
  const selected = revisions?.find((r) => r.id === selectedId) ?? null;
  const restore = useTwoStep(() => {
    if (!selected) return;
    onRestore(selected.title, selected.content_md);
  });
  const { disarm } = restore;
  useEffect(() => {
    disarm();
  }, [selectedId, disarm]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || topOverlay()) return;
      if (selectedId !== null) setSelectedId(null);
      else closeDrawer();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedId, closeDrawer]);
  useDialog(
    drawerRef,
    () => {
      if (selectedId !== null) setSelectedId(null);
      else closeDrawer();
    },
    { level: LAYER.panel, enabled: variant === "overlay" },
  );
  const handleRestore = () => {
    if (!selected) return;
    restore.fire();
  };
  const shellClass =
    variant === "pane"
      ? "motion-fade flex min-h-0 flex-1 flex-col overflow-hidden outline-none"
      : DRAWER.sheet({ desktop: isDesktop, shown: sheet.shown });
  return (
    <>
      {variant === "overlay" && <div className={DRAWER.catcher} onClick={closeDrawer} />}
      <aside
        ref={drawerRef}
        data-history-drawer={variant}
        data-right-drawer-shown={variant === "overlay" && isDesktop && sheet.shown}
        role={variant === "overlay" ? "dialog" : undefined}
        aria-modal={variant === "overlay" ? "true" : undefined}
        aria-label={th("title")}
        tabIndex={-1}
        onTransitionEnd={sheet.onTransitionEnd}
        className={shellClass}
      >
        <header className="flex items-center gap-2 border-b border-line px-4 py-2.5">
          <h2 className="font-display text-sm font-medium">{th("title")}</h2>
          {revisions && (
            <span className="text-xs text-ink-2">
              {revisions.length === 1 ? th("snapshotOne") : th("snapshots", { n: revisions.length })}
            </span>
          )}
          <span className="flex-1" />
          <Button
            size="small"
            variant="quiet"
            icon="close"
            iconOnly
            onClick={closeDrawer}
            aria-label={th("closeAria")}
            title={th("close")}
          />
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {failed && (
            <p className="px-4 py-4 text-sm text-flag" role="alert">
              {th("readFailed")}
            </p>
          )}
          {!failed && revisions === null && (
            <p className="px-4 py-4 text-xs text-ink-2">{th("reading")}</p>
          )}
          {revisions !== null && revisions.length === 0 && (
            <p className="px-4 py-4 text-xs text-ink-2">{th("noHistory")}</p>
          )}
          {revisions?.map((rev) => {
            const active = rev.id === selectedId;
            return (
              <button
                key={rev.id}
                type="button"
                data-revision={rev.id}
                onClick={() => setSelectedId(active ? null : rev.id)}
                className={`mx-2 my-0.5 block w-[calc(100%-16px)] rounded-corner px-2 py-2 text-left ${active ? "bg-spot" : "hover:bg-spot"}`}
              >
                <div className="flex items-baseline gap-2">
                  <span className="text-sm text-ink">{timeAgo(rev.created_at)}</span>
                  <span className="text-2xs text-ink-2">
                    {th(Object.hasOwn(CAUSE_KEY, rev.cause) ? CAUSE_KEY[rev.cause]! : "previousEdit")}
                  </span>
                  <span className="ml-auto text-2xs text-ink-2">
                    {th("wordsCount", { n: countWords(rev.content_md) })}
                  </span>
                </div>
                {rev.title && <p className="mt-0.5 truncate text-xs text-ink-2">{rev.title}</p>}
              </button>
            );
          })}
        </div>

        {selected && (
          <div className="flex min-h-0 flex-1 flex-col border-t border-line-strong">
            <div className="flex items-center gap-2 border-b border-line px-4 py-2 text-xs text-ink-2">
              <span>
                {th("preview")} · {timeAgo(selected.created_at)}
              </span>
              <span className="flex-1" />
              <Button
                size="small"
                variant={restore.armed ? "danger" : "secondary"}
                data-restore-version
                onClick={handleRestore}
              >
                {restore.armed ? th("confirmRestore") : th("restore")}
              </Button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
              <pre className="whitespace-pre-wrap break-words font-mono text-xs text-ink">
                {selected.content_md || th("empty")}
              </pre>
            </div>
          </div>
        )}
      </aside>
    </>
  );
}
