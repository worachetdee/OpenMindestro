"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useActiveApps } from "@/lib/apps";
import { useCompact } from "@/lib/compact";
import { useT, useLang } from "@/lib/i18n";
import { isComposingKey } from "@/lib/keyboard";
import { useCorpus } from "@/lib/store";
import { useDialog } from "@/lib/useDialog";
import { addExamples, planTutorial, trashTutorial, type TutorialPlan } from "@/lib/tutorial-cleanup";
import { positionTour, type TourStep } from "@/lib/tour-position";
import { TOUR } from "@/locales/tour";
import { DUO } from "@/locales/duo";
import { ORGANIZATION } from "@/locales/organization";
import { PixelIcon } from "./PixelIcon";
import { Button } from "./ui/Button";
const icons = {
  notes: "notes",
  capture: "write",
  review: "arrange",
  spark: "north-star",
  mind: "mind",
  tasks: "kanban",
  finish: "check",
} as const;
function Example() {
  const t = useT(TOUR);
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-3 rounded-corner border border-line bg-bg p-3">
      <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
        <span className="inline-flex items-center gap-1">
          <PixelIcon name="file" size={14} />
          {t("walk")}
        </span>
        <span className="text-ink-2">
          <PixelIcon name="link" size={14} />
        </span>
        <span className="inline-flex items-center gap-1">
          <PixelIcon name="file" size={14} />
          {t("photos")}
        </span>
      </div>
      <button
        type="button"
        data-tour-example
        aria-expanded={open}
        aria-controls="tour-idea"
        onClick={() => setOpen(!open)}
        className="mt-1 flex min-h-9 w-full items-center gap-1 text-left text-xs font-medium hover:underline"
      >
        {t("pair")}
        <span className={open ? "rotate-180" : ""}>
          <PixelIcon name="chevronDown" size={14} />
        </span>
      </button>
      <p id="tour-idea" hidden={!open} className="text-sm leading-relaxed">
        {t("idea")}
      </p>
    </div>
  );
}
export default function Walkthrough({ close }: { close: () => void }) {
  const t = useT(TOUR);
  const { activeId, refresh, startDraft, open } = useCorpus();
  const compact = useCompact().active;
  const lang = useLang();
  const [sample, setSample] = useState<"loading" | "can" | "hide" | "added" | "error">("loading");
  useEffect(() => {
    let live = true;
    void planTutorial()
      .then((p) => {
        if (live) setSample(p.total || p.declared ? "hide" : "can");
      })
      .catch(() => {
        if (live) setSample("error");
      });
    return () => {
      live = false;
    };
  }, []);
  async function seed() {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    try {
      const id = await addExamples(lang);
      await refresh();
      open(id);
      setSample("added");
    } catch {
      setSample("error");
    } finally {
      setBusy(false);
      saving.current = false;
    }
  }
  const mobile = useT(DUO);
  const organization = useT(ORGANIZATION);
  const review = compact ? mobile("organize") : organization("review");
  const [shortcut, setShortcut] = useState(false);
  const tasks = useActiveApps().includes("tasks");
  const steps: TourStep[] = ["notes", "capture"];
  steps.push("review", "spark");
  steps.push("mind");
  if (tasks) steps.push("tasks");
  steps.push("finish");
  const [index, setIndex] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const [remove, setRemove] = useState(false);
  const [plan, setPlan] = useState<TutorialPlan | null>(null);
  const [error, setError] = useState<"failed" | "changed" | null>(null);
  const [revision, recheck] = useState(0);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const current = Math.min(index, steps.length - 1);
  const step = steps[current]!;
  const last = step === "finish";
  const loading = last && plan === null && error !== "failed";
  const n = plan?.examples.length ?? 0;
  const partial = !!plan && (plan.declared || plan.total > n);
  useDialog(root, close, { dismissible: !busy });
  useLayoutEffect(() => {
    if (!root.current) return;
    if (body.current) body.current.scrollTop = 0;
    heading.current?.focus({ preventScroll: true });
    return positionTour(root.current, step, setShortcut);
  }, [step]);
  useEffect(() => {
    if (!last) return;
    let active = true;
    void planTutorial()
      .then((result) => {
        if (active) setPlan(result);
      })
      .catch(() => {
        if (active) setError("failed");
      });
    return () => {
      active = false;
    };
  }, [last, revision]);
  function move(delta: number) {
    if (saving.current || current + delta < 0 || current + delta >= steps.length) return;
    setRemove(false);
    setPlan(null);
    setError(null);
    setIndex(current + delta);
  }
  async function finish() {
    if (loading || saving.current) return;
    if (!remove || !plan || !n) {
      close();
      return;
    }
    saving.current = true;
    setBusy(true);
    try {
      await trashTutorial(plan);
    } catch {
      setRemove(false);
      setPlan(null);
      setError("changed");
      recheck((value) => value + 1);
      setBusy(false);
      saving.current = false;
      return;
    }
    if (activeId && plan.examples.some((row) => row.id === activeId)) startDraft();
    await refresh();
    close();
  }
  return createPortal(
    <div
      ref={root}
      role="dialog"
      aria-modal="true"
      aria-labelledby="tour-heading"
      aria-describedby="tour-description"
      data-tour={step}
      tabIndex={-1}
      className="fixed inset-0 z-dialog overflow-hidden text-ink outline-none"
      onKeyDown={(event) => {
        if (
          isComposingKey(event.nativeEvent) ||
          event.target instanceof HTMLInputElement ||
          event.defaultPrevented
        )
          return;
        if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
          event.preventDefault();
          event.stopPropagation();
          move(event.key === "ArrowRight" ? 1 : -1);
        }
      }}
    >
      <div aria-hidden data-tour-safe />
      <div data-tour-veil aria-hidden className="scrim absolute inset-0" />
      <div
        data-tour-panel
        className="absolute flex min-h-0 flex-col overflow-hidden rounded-plate border border-line-strong bg-surface shadow-lg"
      >
        <div className="flex shrink-0 items-center gap-3 px-4 pt-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-2">
            <PixelIcon name={icons[step]} size={16} />
            {t("title")}
          </span>
          <span data-tour-count className="text-xs tabular-nums text-ink-2">
            {t("step", { n: current + 1, total: steps.length })}
          </span>
          <Button
            className="ml-auto"
            size="small"
            variant="quiet"
            data-tour-skip
            disabled={busy}
            onClick={close}
          >
            {t("skip")}
          </Button>
        </div>
        <div aria-hidden className="mx-4 mt-2 flex shrink-0 gap-1">
          {steps.map((id, i) => (
            <span
              key={id}
              className={`h-0.5 flex-1 rounded-full ${i <= current ? "bg-ink" : "bg-line"}`}
            />
          ))}
        </div>
        <div data-tour-content ref={body} className="min-h-0 overflow-y-auto overscroll-contain p-4">
          <h2
            id="tour-heading"
            ref={heading}
            data-dialog-initial-focus
            tabIndex={-1}
            className="font-display text-xl font-bold leading-tight outline-none"
          >
            {last ? t(n ? "last" : "ready") : t(step)}
          </h2>
          <p
            id="tour-description"
            className="mt-2 text-sm leading-relaxed text-ink-2"
            aria-live="polite"
          >
            {last
              ? loading
                ? t("checking")
                : n
                  ? t(n === 1 ? "one" : "count", { n })
                  : t("again")
              : t(step === "spark" && !shortcut ? "viaReview" : `${step}Body`, { review })}
          </p>
          {step === "notes" && sample === "can" && (
            <Button size="small" className="mt-3" data-tour-add busy={busy} onClick={() => void seed()}>
              {t("add")}
            </Button>
          )}
          {step === "notes" && sample === "added" && (
            <p data-tour-added role="status" className="mt-3 text-sm">
              {t("added")}
            </p>
          )}
          {step === "notes" && sample === "error" && <p role="alert">{t("failed")}</p>}
          {step === "spark" && <Example />}
          {last && error && (
            <p data-tour-error role="alert" className="mt-2 text-sm text-flag">
              {t(error)}
            </p>
          )}
          {last && !loading && n > 0 && (
            <fieldset data-tour-options disabled={busy} className="mt-3 grid min-w-0 gap-2">
              <legend className="sr-only">{t("last")}</legend>
              {[false, true].map((trash) => (
                <label
                  key={String(trash)}
                  className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-corner border px-3 py-2 text-sm ${remove === trash ? "border-ink-2 bg-spot" : "border-line hover:bg-spot"}`}
                >
                  <input
                    data-tour-choice={trash ? "trash" : "keep"}
                    type="radio"
                    name="tutorial-folder"
                    value={trash ? "trash" : "keep"}
                    checked={remove === trash}
                    onChange={() => setRemove(trash)}
                    className="size-4 shrink-0 accent-ink"
                  />
                  <span>{t(trash ? (partial ? "partial" : "remove") : "keep")}</span>
                </label>
              ))}
            </fieldset>
          )}
          {last && !loading && partial && (
            <p data-tour-protected className="mt-2 text-xs leading-relaxed text-ink-2">
              {t("protected")}
            </p>
          )}
        </div>
        <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-line px-3 py-2">
          {current > 0 && (
            <Button
              size="regular"
              variant="quiet"
              data-tour-back
              className="mr-auto"
              disabled={busy}
              onClick={() => move(-1)}
            >
              {t("back")}
            </Button>
          )}
          {last ? (
            <Button
              size="regular"
              data-tour-finish
              busy={busy}
              disabled={loading}
              variant={remove ? "danger" : "primary"}
              onClick={() => void finish()}
            >
              {t(remove ? "confirm" : "done")}
            </Button>
          ) : (
            <Button
              size="regular"
              data-tour-next
              variant="primary"
              trailingIcon="chevronRight"
              onClick={() => move(1)}
            >
              {t("next")}
            </Button>
          )}
        </footer>
      </div>
      <div
        data-tour-highlight
        hidden
        aria-hidden
        className="absolute cursor-pointer rounded-corner border-2 border-ink"
        onClick={() => move(1)}
      />
    </div>,
    document.body,
  );
}
