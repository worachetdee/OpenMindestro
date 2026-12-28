"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { ReportButton } from "./ImportSummary";
import { Button } from "@/components/ui/Button";
import { StateMessage } from "@/components/ui/StateMessage";
import { ImportActions, type SetupImport } from "./ImportActions";
import { ACTIVATION } from "@/locales/activation";
import type { ImportSelection } from "@/components/ImportSourcePicker";
import { planImportSession, type ImportResult } from "@/lib/vault";
import { createImportSession, runImportSession, type ImportSession } from "@/lib/importsession";
import { useT } from "@/lib/i18n";
import { IMPORT_INTEGRITY } from "@/locales/import-integrity";
import { SETTINGS_STORAGE } from "@/locales/settings-storage";
const PAGE_SIZE = 50;
export function BatchImport({
  request,
  onClose,
  onImported,
  onBusyChange,
  setup,
}: {
  request: ImportSelection;
  onClose: () => void;
  onImported: (result: ImportResult) => Promise<void>;
  onBusyChange: (busy: boolean) => void;
  setup?: SetupImport;
}) {
  const a = useT(ACTIVATION);
  const t = useT(IMPORT_INTEGRITY),
    ts = useT(SETTINGS_STORAGE);
  const plan = useMemo(() => planImportSession(request.files, request.directory), [request]);
  const [selected, setSelected] = useState(() => new Set(plan.notes.map((_, index) => index)));
  const [page, setPage] = useState(0);
  const [phase, setPhase] = useState<"review" | "analyze" | "commit" | "saved" | "paused" | "done">(
    "review",
  );
  const [error, setError] = useState("");
  const [stopping, setStopping] = useState(false);
  const session = useRef<ImportSession | null>(null);
  const controller = useRef<AbortController | null>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      controller.current?.abort();
    };
  }, []);
  const running = Boolean(controller.current);
  const pages = Math.max(1, Math.ceil(plan.notes.length / PAGE_SIZE));
  const start = async () => {
    if (controller.current || !selected.size) return;
    const run = (controller.current = new AbortController());
    const current = (session.current ??= createImportSession(
      plan.notes.filter((_, index) => selected.has(index)),
      plan.ignored,
      plan.notes.length - selected.size,
    ));
    setError("");
    setStopping(false);
    setPhase("analyze");
    onBusyChange(true);
    try {
      await runImportSession(current, request.source, plan.assets, run.signal, (next) => {
        if (mounted.current) setPhase(next);
      });
      if (mounted.current) setPhase("done");
    } catch (cause) {
      if (mounted.current) {
        setPhase(current.queue.length ? "paused" : "done");
        if (!run.signal.aborted) setError(cause instanceof Error ? cause.message : String(cause));
      }
    } finally {
      try {
        if (mounted.current && !current.queue.length && (!setup || current.result.imported > 0))
          await onImported(current.result);
      } catch {
        if (mounted.current) setError(t("refreshFailed"));
      }
      controller.current = null;
      if (mounted.current) {
        onBusyChange(false);
        setStopping(false);
      }
    }
  };
  const current = session.current;
  return (
    <div
      data-import-session
      data-import-session-phase={phase}
      data-import-session-batches={current?.batches ?? 0}
      tabIndex={-1}
      className="outline-none"
    >
      <h3 className="font-display text-base font-bold text-ink">
        {t(
          phase === "review"
            ? "batchTitle"
            : phase === "done"
              ? "batchDone"
              : phase === "paused"
                ? "batchPaused"
                : "batchProgress",
        )}
      </h3>
      <p className="mt-2 text-xs leading-5 text-ink-2">{t("batchBoundary")}</p>
      {error && (
        <div data-import-error className="mt-3">
          <StateMessage kind="error">
            {error} {t("batchRecovery")}
          </StateMessage>
        </div>
      )}
      {phase === "review" ? (
        <>
          <p className="mt-3 text-sm text-ink-2">
            {t("batchSelection", { count: selected.size, total: plan.notes.length })}
          </p>
          {plan.ignored > 0 && (
            <p className="mt-2 text-xs text-ink-2">{ts("importIgnoredCount", { n: plan.ignored })}</p>
          )}
          <div className="mt-3 max-h-64 overflow-y-auto rounded-corner border border-line">
            {plan.notes.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map((file, offset) => {
              const index = page * PAGE_SIZE + offset;
              return (
                <label
                  key={index}
                  className="flex min-w-0 items-center gap-3 border-b border-line p-3 last:border-b-0"
                >
                  <input
                    type="checkbox"
                    data-import-session-select={index}
                    checked={selected.has(index)}
                    aria-label={t("select", { title: file.name })}
                    onChange={(event) =>
                      setSelected((previous) => {
                        const next = new Set(previous);
                        if (event.target.checked) next.add(index);
                        else next.delete(index);
                        return next;
                      })
                    }
                  />
                  <span className="min-w-0 break-words text-xs leading-5 text-ink-2">
                    {file.webkitRelativePath || file.name}
                  </span>
                </label>
              );
            })}
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <Button
              size="small"
              variant="quiet"
              disabled={page === 0}
              onClick={() => setPage((value) => value - 1)}
            >
              {t("previousPage")}
            </Button>
            <span className="text-xs text-ink-2">
              {t("batchPage", { page: page + 1, total: pages })}
            </span>
            <Button
              size="small"
              variant="quiet"
              disabled={page + 1 >= pages}
              onClick={() => setPage((value) => value + 1)}
            >
              {t("nextPage")}
            </Button>
          </div>
        </>
      ) : (
        current && (
          <div className="mt-4" role="status" aria-live="polite">
            <p className="text-sm text-ink" data-import-session-progress>
              {t("batchCount", { done: current.processed, total: current.total })}
            </p>
            <progress
              aria-label={t("batchProgress")}
              value={current.processed}
              max={current.total}
              className="mt-2 h-1.5 w-full accent-ink"
            />
            <p className="mt-2 text-xs leading-5 text-ink-2">
              {ts("importCompleteNote", {
                imported: current.result.imported,
                skipped: current.result.skipped,
              })}
            </p>
            {!!current.result.unreadable?.length && (
              <p className="mt-2 text-xs leading-5 text-flag">
                {ts("importUnreadableCount", { n: current.result.unreadable.length })}
              </p>
            )}
            {!!current.result.warnings?.length && (
              <p className="mt-2 text-xs leading-5 text-flag">
                {t("missing", { count: current.result.warnings.length })}
              </p>
            )}
            {stopping && <p className="mt-2 text-xs text-ink-2">{t("batchStopping")}</p>}
          </div>
        )
      )}
      <ImportActions
        setup={setup}
        done={phase === "done"}
        className="mt-4 flex flex-wrap justify-end gap-2"
      >
        <Button
          size={setup ? "large" : "small"}
          variant="quiet"
          data-import-session-back
          disabled={running || setup?.busy}
          onClick={onClose}
        >
          {phase === "done" && setup
            ? a("moreImport")
            : ts(phase === "done" ? "importDone" : "importBack")}
        </Button>
        {current && !running && <ReportButton result={current.result} />}
        {running ? (
          <Button
            size="small"
            variant="secondary"
            data-import-session-stop
            disabled={stopping}
            onClick={() => {
              setStopping(true);
              controller.current?.abort();
            }}
          >
            {t("batchStop")}
          </Button>
        ) : (
          phase !== "done" && (
            <Button
              size={setup ? "large" : "small"}
              variant="primary"
              data-import-session-start
              disabled={!selected.size}
              onClick={() => void start()}
            >
              {phase === "review" ? ts("importCommit", { n: selected.size }) : t("batchResume")}
            </Button>
          )
        )}
      </ImportActions>
    </div>
  );
}
