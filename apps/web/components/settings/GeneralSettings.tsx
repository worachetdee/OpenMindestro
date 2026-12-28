"use client";
import { Button } from "@/components/ui/Button";
import { HIGHLIGHT } from "@/lib/ui";
import { LanguageChoices } from "@/components/LanguageChoices";
import {
  DATE_FORMATS,
  formatDate,
  formatTime,
  setDateFormat,
  setTimeFormat,
  TIME_FORMATS,
  useDatetime,
} from "@/lib/datetime";
import { tr, useLang, useT } from "@/lib/i18n";
import { SETTINGS } from "@/locales/settings";
import { useEffect, useState } from "react";
import { APP_REGISTRY, useActiveApps } from "@/lib/apps";
import { landingChoices, readLandingPref, writeLandingPref } from "@/lib/landingpage";
import { setSidebarStyle, useSidebarStyle, type SidebarStyle } from "@/lib/sidebarstyle";
import { APPS } from "@/locales/apps";
import { NAV } from "@/locales/chrome";
export function DateTimeSection() {
  const lang = useLang();
  const ts = useT(SETTINGS);
  const dt = useDatetime();
  const now = new Date();
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <span className="text-xs text-ink-2">{ts("dateFormat")}</span>

        <div className={`${HIGHLIGHT.group} flex flex-wrap gap-1`}>
          {DATE_FORMATS.map((f) => (
            <Button
              key={f}
              size="small"
              variant="choice"
              selected={dt.date === f}
              data-date-pick={f}
              onClick={() => setDateFormat(f)}
            >
              {f === "auto" ? ts("dtAuto") : formatDate(now, lang, f)}
            </Button>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-xs text-ink-2">{ts("timeFormat")}</span>
        <div className={`${HIGHLIGHT.group} flex flex-wrap gap-1`}>
          {TIME_FORMATS.map((f) => (
            <Button
              key={f}
              size="small"
              variant="choice"
              selected={dt.time === f}
              data-time-pick={f}
              onClick={() => setTimeFormat(f)}
            >
              {f === "auto" ? ts("dtAuto") : formatTime(now, lang, f)}
            </Button>
          ))}
        </div>
      </div>
      <span data-datetime-preview className="text-sm text-ink">
        {formatDate(now, lang, dt.date)} · {formatTime(now, lang, dt.time)}
      </span>
      <span className="text-xs text-ink-2">{ts("dtHint")}</span>
    </div>
  );
}
export function LanguageSection() {
  const ts = useT(SETTINGS);
  return (
    <div className="flex flex-col gap-2">
      <LanguageChoices allowMore />
      <span className="text-xs text-ink-2">{ts("firstVisitHint")}</span>
    </div>
  );
}
export function LandingSection() {
  const ts = useT(SETTINGS);
  const ta = useT(APPS);
  const lang = useLang();
  const apps = useActiveApps();
  const shelf = apps.join(",");
  const [pick, setPick] = useState<string | null>(null);
  useEffect(() => {
    setPick(readLandingPref());
  }, [shelf]);
  const choose = (id: string) => {
    writeLandingPref(id);
    setPick(id);
  };
  const name = (id: string) => {
    const app = APP_REGISTRY.find((a) => a.id === id);
    if (app) return ta(app.name);
    return NAV[id] ? tr(NAV[id], lang) : id;
  };
  return (
    <div className="flex flex-col gap-2">
      <div className={`${HIGHLIGHT.group} flex flex-wrap items-center gap-1`}>
        {landingChoices(apps).map((id) => (
          <Button
            key={id}
            size="small"
            variant="choice"
            selected={pick === id}
            data-landing-pick={id}
            onClick={() => choose(id)}
          >
            {name(id)}
          </Button>
        ))}
      </div>
      <span className="text-xs text-ink-2">{ts("landingHint")}</span>
    </div>
  );
}
export function SidebarStyleSection() {
  const ts = useT(SETTINGS);
  const style = useSidebarStyle();
  const choices: SidebarStyle[] = ["single", "detailed"];
  return (
    <div className="flex flex-col gap-2">
      <div className={`${HIGHLIGHT.group} flex flex-wrap items-center gap-1`}>
        {choices.map((choice) => (
          <Button
            key={choice}
            size="small"
            variant="choice"
            selected={style === choice}
            data-sidebar-style={choice}
            onClick={() => setSidebarStyle(choice)}
          >
            {choice === "single" ? ts("sidebarSingle") : ts("sidebarDetailed")}
          </Button>
        ))}
      </div>
      <span className="text-xs text-ink-2">{ts("sidebarHint")}</span>
    </div>
  );
}
