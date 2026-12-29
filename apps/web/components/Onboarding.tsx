"use client";
import { useRef, useState } from "react";
import { ImportSourcePicker, type ImportSelection } from "./ImportSourcePicker";
import { ImportCenter } from "./ImportCenter";
import { BackupDialog } from "./BackupDialog";
import { HeaderNode } from "./HeaderNode";
import { LanguageChoices } from "./LanguageChoices";
import { Button } from "./ui/Button";
import { SETUP } from "./ui/cardStyles";
import { useDialog } from "@/lib/useDialog";
import { LAYER } from "@/lib/layers";
import { useCorpus } from "@/lib/store";
import { useRouter } from "@/lib/router";
import { setting } from "@/lib/settings-registry";
import { useDuoPosture } from "@/lib/duo";
import { useT } from "@/lib/i18n";
import { ACTIVATION } from "@/locales/activation";
import { TOUR } from "@/locales/tour";
import { LOCAL } from "@/locales/local";

export function Onboarding() {
  const { mode, finishSetup, refresh, open, startDraft, setLastImport } = useCorpus();
  const [selection, select] = useState<ImportSelection | null>(null);
  const [tour, setTour] = useState(false),
    guide = useT(TOUR);
  const [busy, setBusy] = useState(false),
    [restore, setRestore] = useState(false);
  const [footer, setFooter] = useState<HTMLDivElement | null>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const t = useT(ACTIVATION),
    l = useT(LOCAL);
  const router = useRouter();
  const posture = useDuoPosture(),
    folded = posture === "book" || posture === "desk";
  const finish = () => {
    // Keep an explicit Settings link through first use. A requested tour
    // needs the editor as its starting point.
    const topic = location.pathname.match(/^\/settings\/([\w-]+)$/)?.[1];
    finishSetup();
    if (tour) router.replace("/write?tour=1");
    else if (!topic || !setting(topic)) router.replace("/write");
  };
  const start = () => {
    startDraft();
    finish();
  };
  useDialog(dialog, () => (selection ? select(null) : start()), {
    level: LAYER.flow,
    dismissible: !busy,
  });
  const storage = (
    <>
      <p className="mt-5 text-sm leading-relaxed text-ink-2">
        {mode === "memory" ? (
          <strong role="alert">{l("temporary")}</strong>
        ) : location.port !== "47183" ? (
          l("alternateAddress", { address: location.host })
        ) : (
          l("where")
        )}
      </p>
      <label className="mt-3 inline-flex min-h-8 cursor-pointer items-center gap-2 text-sm">
        <input
          type="checkbox"
          data-setup-tour
          checked={tour}
          className="size-4 accent-ink"
          onChange={(e) => setTour(e.target.checked)}
        />
        {guide("setup")}
      </label>
    </>
  );
  const intro = (
    <div data-setup-introduction>
      <h1 id="onboarding-heading" data-dialog-initial-focus tabIndex={-1} className={SETUP.heading}>
        {t(selection ? "reviewTitle" : "importTitle")}
      </h1>
      <p className={SETUP.lead}>{t(selection ? "reviewBody" : "importBody")}</p>
      {!selection && (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <span className={SETUP.label}>{t("language")}</span>
          <LanguageChoices allowMore />
        </div>
      )}
    </div>
  );
  return (
    <div data-onboarding="0" className="fixed inset-0 z-flow flex bg-bg">
      <div
        data-onboarding-header-node
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-[env(safe-area-inset-top,0px)] flex justify-center"
      >
        <HeaderNode />
      </div>
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboarding-heading"
        tabIndex={-1}
        className="mx-auto flex h-full min-h-0 w-full max-w-4xl flex-col px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] outline-none sm:px-8 md:py-7"
      >
        <div data-setup-overview className="contents">
          <header className="h-10 shrink-0" />
          <ol className="mb-1 grid shrink-0 grid-cols-2 gap-3 sm:mb-2">
            {(["importStep", "reviewTitle"] as const).map((step, index) => {
              const current = index === (selection ? 1 : 0);
              return (
                <li key={step} aria-current={current ? "step" : undefined} className="min-w-0">
                  <div
                    aria-hidden
                    className={`mb-1.5 h-1 rounded-full transition-colors duration-200 motion-reduce:transition-none ${index === 0 || selection ? "bg-ink" : "bg-line"}`}
                  />
                  <span
                    className={`block break-words text-sm leading-5 ${current ? "font-medium text-ink" : "text-ink-2"}`}
                  >
                    {t(step)}
                  </span>
                </li>
              );
            })}
          </ol>
          {folded && intro}
          {folded && !selection && storage}
        </div>
        <div data-onboarding-scroll className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <div
            key={selection ? "review" : "choose"}
            data-onboarding-content
            data-step-direction={selection ? "forward" : "back"}
            className="motion-step py-4 sm:py-6"
          >
            {!folded && intro}
            {selection && footer ? (
              <div className={`mt-6 ${SETUP.plate}`}>
                <ImportCenter
                  initialSelection={selection}
                  inline
                  setup={{ footer, busy, next: start }}
                  onClose={() => select(null)}
                  onBusyChange={setBusy}
                  onImported={async (result) => {
                    setLastImport(result);
                    await refresh();
                    if (result.ids[0]) open(result.ids[0]);
                    finish();
                  }}
                />
              </div>
            ) : (
              <div className="mt-5 sm:mt-6">
                <ImportSourcePicker dress="setup" onSelect={select} />
                {!folded && storage}
              </div>
            )}
          </div>
        </div>
        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
          {!selection && mode !== "memory" && (
            <Button
              size="large"
              variant="quiet"
              data-setup-restore
              onClick={() => setRestore(true)}
            >
              {t("restoreAction")}
            </Button>
          )}
          <div
            className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-1"
            ref={setFooter}
          >
            {!selection && (
              <Button variant="secondary" size="large" data-onboarding-next onClick={start}>
                {l("start")}
              </Button>
            )}
          </div>
        </footer>
      </div>
      {restore && <BackupDialog restore close={() => setRestore(false)} />}
    </div>
  );
}
