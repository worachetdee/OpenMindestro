"use client";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { ReportButton } from "./ImportSummary";
import { Button } from "@/components/ui/Button";
import { PixelIcon } from "@/components/PixelIcon";
import { useDialog } from "@/lib/useDialog";
import { StateMessage } from "@/components/ui/StateMessage";
import { repeatedTitleLength } from "@/lib/importplan";
import { SCROLL } from "@/lib/ui";
import { ImportSourcePicker, type ImportSelection } from "@/components/ImportSourcePicker";
import { BatchImport } from "@/components/BatchImport";
import { ImportActions, type SetupImport } from "./ImportActions";
import { ACTIVATION } from "@/locales/activation";
import { useT } from "@/lib/i18n";
import {
  analyzeDirectory,
  analyzeImport,
  commitImport,
  planImportSession,
  type ImportAnalysis,
  type ImportResult,
} from "@/lib/vault";
import { SETTINGS_STORAGE } from "@/locales/settings-storage";
import { IMPORT_INTEGRITY } from "@/locales/import-integrity";
import { LAYER } from "@/lib/layers";
interface ImportCenterProps {
  overlayLevel?: number;
  initialSelection?: ImportSelection;
  inline?: boolean;
  setup?: SetupImport;
  appChoices?: boolean;
  onBusyChange?: (busy: boolean) => void;
  onClose: () => void;
  onImported: (result: ImportResult) => Promise<void>;
}
export function ImportCenter({
  onClose,
  onImported,
  overlayLevel = LAYER.flow,
  initialSelection,
  inline = false,
  setup,
  appChoices,
  onBusyChange,
}: ImportCenterProps) {
  const t = useT(SETTINGS_STORAGE);
  const a = useT(ACTIVATION);
  const ti = useT(IMPORT_INTEGRITY);
  const [analysis, setAnalysis] = useState<ImportAnalysis | null>(null);
  const [busy, setBusy] = useState<"analyze" | "commit" | null>(initialSelection ? "analyze" : null);
  const [done, setDone] = useState<ImportResult | null>(null);
  const [error, setError] = useState("");
  const [batchRequest, setBatchRequest] = useState<ImportSelection | null>(null);
  const [batchBusy, setBatchBusy] = useState(false);
  const blocked = Boolean(busy) || batchBusy;
  const [omitTitles, setOmitTitles] = useState(false);
  const [selection, setSelection] = useState<Set<string>>(new Set());
  const repeatedTitles = useMemo(
    () =>
      analysis?.items.filter(
        (item) =>
          item.format === "markdown" &&
          item.duplicate !== "exact" &&
          selection.has(item.key) &&
          repeatedTitleLength(item.title, item.markdown) > 0,
      ).length ?? 0,
    [analysis, selection],
  );
  const writing = useRef(false);
  const analyzing = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      analyzing.current?.abort();
      analyzing.current = null;
    },
    [],
  );
  const dialog = useRef<HTMLDivElement>(null);
  useDialog(dialog, onClose, { level: overlayLevel, enabled: !inline, dismissible: !blocked });
  useLayoutEffect(() => {
    onBusyChange?.(blocked);
  }, [blocked, onBusyChange]);
  useLayoutEffect(() => {
    if (!inline || blocked) return;
    const target = dialog.current?.querySelector<HTMLElement>(
      "[data-import-error], [data-import-preview], [data-import-complete], [data-import-session]",
    );
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: "nearest" });
  }, [inline, blocked, error, analysis, done, batchRequest]);
  const ready = useMemo(
    () =>
      analysis?.items.filter((item) => item.duplicate !== "exact" && selection.has(item.key)).length ??
      0,
    [analysis, selection],
  );
  const exact = useMemo(
    () => analysis?.items.filter((item) => item.duplicate === "exact").length ?? 0,
    [analysis],
  );
  const changed = useMemo(
    () => analysis?.items.filter((item) => item.duplicate === "changed").length ?? 0,
    [analysis],
  );
  const repairable = useMemo(
    () => analysis?.items.filter((item) => item.duplicate === "repair").length ?? 0,
    [analysis],
  );
  const selected = async (request: ImportSelection) => {
    const { files, source, directory } = request;
    if (files.length === 0 || writing.current || analyzing.current) return;
    const controller = new AbortController();
    analyzing.current = controller;
    setBusy("analyze");
    setError("");
    try {
      const plan = planImportSession(files, directory);
      if (plan.batched && plan.notes.length) {
        setBatchRequest(request);
        return;
      }
      const next = directory
        ? await analyzeDirectory(files, source, controller.signal)
        : await analyzeImport(files, source, controller.signal);
      controller.signal.throwIfAborted();
      setOmitTitles(false);
      setAnalysis(next);
      setSelection(
        new Set(
          next.items
            .filter((item) => item.duplicate !== "exact" && item.duplicate !== "repair")
            .map((item) => item.key),
        ),
      );
    } catch (cause) {
      if (!controller.signal.aborted)
        setError(`${t("importAnalyzeFailed")} ${cause instanceof Error ? cause.message : ""}`);
    } finally {
      if (analyzing.current === controller) {
        analyzing.current = null;
        setBusy(null);
      }
    }
  };
  useEffect(() => {
    if (initialSelection) void selected(initialSelection);
  }, [initialSelection]);
  const importNow = async () => {
    if (!analysis || ready === 0 || busy || writing.current) return;
    writing.current = true;
    setBusy("commit");
    setError("");
    try {
      const result = await commitImport(analysis, selection, omitTitles);
      setDone(result);
      try {
        await onImported(result);
      } catch {
        setError(ti("refreshFailed"));
      }
    } catch (cause) {
      setError(`${t("importCommitFailed")} ${cause instanceof Error ? cause.message : ""}`);
    } finally {
      writing.current = false;
      setBusy(null);
    }
  };
  return (
    <ImportFrame
      inline={inline}
      dialog={dialog}
      overlayLevel={overlayLevel}
      busy={blocked}
      onClose={onClose}
    >
      {batchRequest ? (
        <div className={inline ? "" : "min-h-0 overflow-y-auto p-4"}>
          <BatchImport
            request={batchRequest}
            onBusyChange={setBatchBusy}
            onImported={onImported}
            setup={setup}
            onClose={() => {
              if (initialSelection) onClose();
              else {
                setBatchRequest(null);
                setBatchBusy(false);
              }
            }}
          />
        </div>
      ) : (
        <>
          <div
            className={
              inline
                ? ""
                : `${SCROLL.viewportFade} overflow-hidden [--scroll-viewport-fade-bg:var(--surface)]`
            }
          >
            <div className={inline ? "" : "h-full overflow-y-auto p-4"}>
              {inline && error && (
                <div data-import-error tabIndex={-1} className="outline-none">
                  <StateMessage kind="error" className="mb-4">
                    {error}
                  </StateMessage>
                </div>
              )}
              {done ? (
                <div
                  data-import-complete
                  tabIndex={inline ? -1 : undefined}
                  className="flex min-h-56 flex-col items-center justify-center text-center outline-none"
                >
                  <span className="text-ink">
                    <PixelIcon name="transfer" size={24} />
                  </span>
                  <p className="mt-3 font-display text-base font-bold text-ink">
                    {t("importCompleteTitle")}
                  </p>
                  <ReportButton result={done} />
                  <p className="mt-1 max-w-sm text-sm text-ink-2">
                    {t("importCompleteNote", {
                      imported: done.imported,
                      skipped: done.skipped,
                    })}
                  </p>
                </div>
              ) : busy === "analyze" ? (
                <div
                  data-import-analyzing
                  className="flex min-h-56 flex-col items-center justify-center gap-3 text-sm text-ink-2"
                >
                  <p role="status">{t("importAnalyzing")}</p>
                  <Button
                    size="small"
                    variant="secondary"
                    data-import-cancel-analysis
                    onClick={() => analyzing.current?.abort()}
                  >
                    {ti("cancel")}
                  </Button>
                </div>
              ) : analysis ? (
                <div data-import-preview tabIndex={inline ? -1 : undefined} className="outline-none">
                  <p className="font-display text-base font-bold text-ink">{t("importPreviewTitle")}</p>
                  <p className="mt-1 text-sm text-ink-2">
                    {t("importPreviewSummary", { ready, exact })}
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-ink-2">{ti("boundary")}</p>
                  {!!analysis.warnings?.length && (
                    <p data-import-image-warnings className="mt-2 text-xs leading-relaxed text-flag">
                      {ti("missing", { count: analysis.warnings.length })}
                    </p>
                  )}
                  <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2">
                    <span>{t("importAttachmentCount", { n: analysis.attachments.length })}</span>
                    <span>{t("importIgnoredCount", { n: analysis.ignored })}</span>
                    {analysis.unreadable.length > 0 && (
                      <span>{t("importUnreadableCount", { n: analysis.unreadable.length })}</span>
                    )}
                  </div>
                  {repeatedTitles > 0 && (
                    <label className="mt-2 flex min-h-11 cursor-pointer items-center gap-2 text-xs leading-relaxed text-ink">
                      <input
                        type="checkbox"
                        data-import-omit-titles
                        checked={omitTitles}
                        disabled={Boolean(busy)}
                        onChange={(event) => setOmitTitles(event.target.checked)}
                        className="h-4 w-4 shrink-0"
                      />
                      {ti("omitTitles", { count: repeatedTitles })}
                    </label>
                  )}
                  {changed > 0 && (
                    <p
                      data-import-conflicts
                      className="mt-3 rounded-corner-sm bg-spot px-3 py-2 text-xs text-ink-2"
                    >
                      {t("importChangedNote", { n: changed })}
                    </p>
                  )}
                  {repairable > 0 && (
                    <p
                      data-import-repairs
                      className="mt-3 rounded-corner-sm bg-spot px-3 py-2 text-xs text-ink-2"
                    >
                      {t("importRepairNote", { n: repairable })}
                    </p>
                  )}
                  {analysis.items.length === 0 ? (
                    <p className="mt-6 text-sm text-ink-2">{t("importNothingFound")}</p>
                  ) : (
                    <div className="mt-4 overflow-hidden rounded-corner border border-line">
                      {analysis.items.map((item) => (
                        <label
                          key={item.key}
                          data-import-preview-item
                          data-import-duplicate={item.duplicate}
                          className="flex items-center gap-3 border-b border-line px-3 py-2 last:border-b-0"
                        >
                          <input
                            type="checkbox"
                            data-import-select={item.key}
                            aria-label={ti("select", { title: item.title || t("untitled") })}
                            checked={selection.has(item.key)}
                            disabled={Boolean(busy) || item.duplicate === "exact"}
                            onChange={(event) => {
                              const checked = event.target.checked;
                              setSelection((previous) => {
                                const next = new Set(previous);
                                if (checked) next.add(item.key);
                                else next.delete(item.key);
                                return next;
                              });
                            }}
                            className="h-4 w-4 shrink-0"
                          />
                          <span className="shrink-0 text-ink-2">
                            <PixelIcon name={item.kind === "task" ? "task" : "file"} size={14} />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm text-ink">{item.title || t("untitled")}</p>
                            <p className="truncate text-2xs text-ink-2">
                              {item.folder || item.sourcePath}
                            </p>
                          </div>
                          <span className="shrink-0 rounded-corner-sm bg-spot px-1.5 py-0.5 text-3xs text-ink-2">
                            {item.duplicate === "exact"
                              ? t("importAlreadyHere")
                              : item.duplicate === "changed"
                                ? t("importSeparateCopy")
                                : item.duplicate === "repair"
                                  ? t("importRepairCopy")
                                  : item.format.toUpperCase()}
                          </span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div>
                  <p className="text-sm leading-relaxed text-ink-2">{t("importCenterIntro")}</p>
                  {!setup && (
                    <div className="mt-4">
                      <ImportSourcePicker
                        dress={appChoices ? "setup" : "app"}
                        onSelect={(selection) => void selected(selection)}
                        disabled={Boolean(busy)}
                      />
                    </div>
                  )}
                </div>
              )}
              {!inline && error && (
                <div data-import-error>
                  <StateMessage kind="error" className="mt-3">
                    {error}
                  </StateMessage>
                </div>
              )}
            </div>
          </div>

          <ImportActions
            setup={setup}
            done={Boolean(done)}
            className={
              inline
                ? "mt-4 flex flex-wrap items-center justify-end gap-2"
                : "flex shrink-0 items-center justify-end gap-2 border-t border-line px-4 py-3"
            }
          >
            {done ? (
              <Button
                size={setup ? "large" : "small"}
                data-import-more
                variant={setup ? "quiet" : "primary"}
                onClick={onClose}
                disabled={blocked}
              >
                {setup ? a("moreImport") : t("importDone")}
              </Button>
            ) : analysis ? (
              <>
                <Button
                  size={setup ? "large" : "small"}
                  variant="secondary"
                  data-import-back
                  disabled={Boolean(busy)}
                  onClick={() => {
                    if (initialSelection) {
                      onClose();
                      return;
                    }
                    setAnalysis(null);
                    setError("");
                  }}
                >
                  {t("importBack")}
                </Button>
                <Button
                  size={setup ? "large" : "small"}
                  variant="primary"
                  data-import-commit
                  disabled={ready === 0}
                  busy={busy === "commit"}
                  onClick={() => void importNow()}
                >
                  {t("importCommit", { n: ready })}
                </Button>
              </>
            ) : (
              <Button
                size={setup ? "large" : "small"}
                data-import-back
                variant="secondary"
                disabled={Boolean(busy)}
                onClick={onClose}
              >
                {t(inline ? "importBack" : "importClose")}
              </Button>
            )}
          </ImportActions>
        </>
      )}
    </ImportFrame>
  );
}
function ImportFrame({
  inline,
  dialog,
  overlayLevel,
  busy,
  onClose,
  children,
}: {
  inline: boolean;
  dialog: RefObject<HTMLDivElement | null>;
  overlayLevel: number;
  busy: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const t = useT(SETTINGS_STORAGE);
  if (inline)
    return (
      <div
        ref={dialog}
        data-import-inline
        role="region"
        aria-label={t("importCenterTitle")}
        aria-busy={busy}
      >
        {children}
      </div>
    );
  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      data-import-center-dialog
      className="motion-fade fixed inset-0 z-flow flex items-center justify-center scrim p-4"
      style={{ zIndex: overlayLevel }}
      onMouseDown={() => {
        if (!busy) onClose();
      }}
    >
      <div
        role="dialog"
        ref={dialog}
        tabIndex={-1}
        aria-modal="true"
        aria-label={t("importCenterTitle")}
        onMouseDown={(event) => event.stopPropagation()}
        className="motion-pop flex max-h-[min(720px,calc(100dvh-2rem))] w-full max-w-2xl flex-col overflow-hidden rounded-corner border border-line-strong bg-surface outline-none"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-line px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <span className="text-ink-2">
              <PixelIcon name="transfer" size={16} />
            </span>
            <h2 className="font-display text-sm font-bold text-ink">{t("importCenterTitle")}</h2>
          </div>
          <Button
            size="small"
            variant="quiet"
            icon="close"
            iconOnly
            disabled={busy}
            onClick={onClose}
            aria-label={t("importClose")}
            title={t("importClose")}
          />
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}
