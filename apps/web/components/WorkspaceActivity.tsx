"use client";
import { viewSettings } from "@/lib/view-settings";

import { createPortal } from "react-dom";
import { useEffect, useMemo, useState } from "react";
import { useCompact } from "@/lib/compact";
import { EV } from "@/lib/events";
import { useT } from "@/lib/i18n";
import { useOrganization } from "@/lib/organization/useOrganization";
import { ORGANIZATION } from "@/locales/organization";
import { LOCAL } from "@/locales/local";
import { WorkspaceReview } from "./WorkspaceReview";
import { PixelIcon } from "./PixelIcon";
import { useCorpus } from "@/lib/store";

function running() {
  return viewSettings.getItem("om-organize") !== "off";
}
export function WorkspaceActivity() {
  const { active, activityHost } = useCompact();
  const { mode, notes } = useCorpus();
  const revisions = useMemo(() => notes.map((n) => n.id + ":" + n.updated_at).join(","), [notes]);
  const [enabled, setEnabled] = useState(running);
  const [panel, setPanel] = useState<"spark" | "review" | null>(null);
  const { state, rescan } = useOrganization(enabled && mode !== "readonly", revisions);
  const { plan, phase, total, scanned } = state;
  const t = useT(ORGANIZATION),
    l = useT(LOCAL);
  useEffect(() => {
    const openReview = () => setPanel("review"),
      spark = () => setPanel("spark");
    const sync = () => setEnabled(running());
    window.addEventListener(EV.review, openReview);
    window.addEventListener(EV.sparks, spark);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(EV.review, openReview);
      window.removeEventListener(EV.sparks, spark);
      window.removeEventListener("storage", sync);
    };
  }, []);
  const toggle = () => {
    viewSettings.setItem("om-organize", enabled ? "off" : "on");
    setEnabled(!enabled);
  };
  const count =
    plan.topics.length + plan.connections.filter((c) => !c.linked).length + plan.copies.length;
  const label =
    phase === "scanning"
      ? t("progress", { done: scanned, total })
      : count
        ? t("results", { count })
        : t("review");
  const detail = t("title") + " · " + label;
  const actions = (
    <div data-activity-actions className={active ? "flex min-w-0 items-center" : "contents"}>
      <button
        type="button"
        data-workspace-activity={phase}
        aria-label={detail}
        title={detail}
        aria-haspopup="dialog"
        aria-expanded={panel === "review"}
        onClick={() => setPanel("review")}
        className="relative flex h-6 max-w-[26vw] min-w-0 items-center gap-1.5 rounded-corner-sm px-1 text-xs text-ink-2 hover:bg-spot hover:text-ink focus-visible:ring-2 focus-visible:ring-ink focus-visible:outline-none"
      >
        <span className="relative shrink-0">
          <PixelIcon name="arrange" size={16} />
          {count > 0 && (
            <span aria-hidden className="absolute -top-0.5 -right-1 h-1.5 w-1.5 rounded-full bg-ink" />
          )}
        </span>
        <span data-review-label className="hidden min-w-0 truncate md:block">
          {t("review")}
        </span>
        {phase === "scanning" && !active && (
          <progress
            aria-label={label}
            value={scanned}
            max={Math.max(1, total)}
            className="pointer-events-none absolute inset-x-1 bottom-0 h-0.5 w-[calc(100%-0.5rem)] accent-ink"
          />
        )}
      </button>
      <button
        type="button"
        data-workspace-spark
        aria-label={l("sparks")}
        title={l("sparks")}
        aria-haspopup="dialog"
        aria-expanded={panel === "spark"}
        onClick={() => setPanel("spark")}
        className="relative flex h-7 min-w-0 items-center gap-1 rounded-corner-sm bg-spot px-1.5 text-xs text-ink hover:bg-ink/10 focus-visible:ring-2 focus-visible:ring-ink focus-visible:outline-none"
      >
        <span className="shrink-0">
          <PixelIcon name="north-star" />
        </span>
        <span data-spark-label className="truncate">
          {l("sparks")}
        </span>
      </button>
    </div>
  );
  return (
    <>
      {active ? activityHost && createPortal(actions, activityHost) : actions}
      {panel && (
        <WorkspaceReview
          state={state}
          enabled={enabled}
          startSpark={panel === "spark"}
          toggle={toggle}
          rescan={rescan}
          onClose={() => setPanel(null)}
        />
      )}
    </>
  );
}
