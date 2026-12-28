"use client";
import { Button } from "@/components/ui/Button";
import { HIGHLIGHT } from "@/lib/ui";
import {
  applyBackgroundEffect,
  BACKGROUND_EFFECTS,
  observeBackground,
  type BackgroundEffect,
} from "@/lib/background";
import { EV } from "@/lib/events";
import { useT } from "@/lib/i18n";
import { ThemeChoices } from "@/components/ThemeChoices";
import {
  applyTypeTheme,
  readTypeTheme,
  TYPE_THEMES,
  typeThemeFace,
  type TypeTheme,
} from "@/lib/typetheme";
import { SETTINGS } from "@/locales/settings";
import { useEffect, useState, useSyncExternalStore } from "react";
import { SettingsGroup } from "./SettingsGroup";
const PALETTES = ["paper", "mono"] as const;
type Palette = (typeof PALETTES)[number];
function subscribeTypeTheme(changed: () => void) {
  window.addEventListener(EV.typeTheme, changed);
  return () => window.removeEventListener(EV.typeTheme, changed);
}
export function ThemeSection() {
  const ts = useT(SETTINGS);
  const [palette, setPalette] = useState<Palette | null>(null);
  const typeTheme = useSyncExternalStore<TypeTheme | null>(
    subscribeTypeTheme,
    readTypeTheme,
    () => null,
  );
  useEffect(() => {
    const pl = document.documentElement.dataset.palette;
    setPalette(pl && (PALETTES as readonly string[]).includes(pl) ? (pl as Palette) : "paper");
  }, []);
  const applyPalette = (next: Palette) => {
    if (next === "paper") delete document.documentElement.dataset.palette;
    else document.documentElement.dataset.palette = next;
    try {
      localStorage.setItem("om-palette", next);
    } catch {}
    setPalette(next);
  };
  const palName: Record<Palette, string> = {
    paper: ts("palPaper"),
    mono: ts("palMono"),
  };
  const typeName: Record<TypeTheme, string> = {
    simplicity: ts("typeSimplicity"),
    novelist: ts("typeNovelist"),
    professional: ts("typeProfessional"),
  };
  return (
    <>
      <SettingsGroup title={ts("theme")}>
        <ThemeChoices />

        <div
          role="group"
          aria-label={ts("paletteLabel")}
          className={`${HIGHLIGHT.group} flex flex-wrap items-center gap-1`}
        >
          <span className="mr-2 text-xs text-ink-2">{ts("paletteLabel")}</span>
          {PALETTES.map((opt) => (
            <Button
              key={opt}
              size="small"
              variant="choice"
              selected={palette === opt}
              data-palette-pick={opt}
              onClick={() => applyPalette(opt)}
            >
              <span
                aria-hidden
                className={`size-3 rounded-full border border-line-strong ${opt === "paper" ? "bg-[#eae4d6]" : "bg-[#b3b3b3]"}`}
              />
              {palName[opt]}
            </Button>
          ))}
        </div>
      </SettingsGroup>
      <SettingsGroup title={ts("typeTitle")}>
        <div className="flex flex-col gap-1.5">
          <div
            role="group"
            aria-label={ts("typeTitle")}
            className={`${HIGHLIGHT.group} flex flex-wrap items-center gap-1`}
          >
            {TYPE_THEMES.map((opt) => (
              <Button
                key={opt}
                size="small"
                variant="choice"
                selected={typeTheme === opt}
                data-type-pick={opt}
                onClick={() => applyTypeTheme(opt)}
                style={typeThemeFace(opt)}
              >
                {typeName[opt]}
              </Button>
            ))}
          </div>
          <span className="text-xs text-ink-2">{ts("typeHint")}</span>
        </div>
      </SettingsGroup>
    </>
  );
}
function BackgroundPreview({ effect }: { effect: BackgroundEffect }) {
  return (
    <svg aria-hidden viewBox="0 0 96 40" className="h-10 w-full max-w-28 text-ink-2">
      {effect === "particles" && (
        <g fill="currentColor">
          <path d="M17 6h2v3h3v2h-3v3h-2v-3h-3V9h3zM55 2h2v2h2v2h-2v2h-2V6h-2V4h2zM83 17h2v2h2v2h-2v2h-2v-2h-2v-2h2z" />
          <path opacity=".7" d="M6 24h3v3H6zM77 4h3v3h-3zM37 9h2v2h-2zM14 31h2v2h-2zM80 32h2v2h-2z" />
        </g>
      )}
      <rect
        x="22"
        y="16"
        width="52"
        height="23"
        rx="4"
        stroke="currentColor"
        opacity=".65"
        fill="none"
      />
      <path d="M29 23h19m-19 5h37m-37 5h22" stroke="currentColor" strokeWidth="2" opacity=".55" />
      {effect === "snowing" && (
        <g fill="currentColor">
          <path d="M6 4h2v2H6zM14 17h3v3h-3zM36 5h2v2h-2zM47 9h2v2h-2zM60 2h3v3h-3zM81 7h2v2h-2zM86 19h2v2h-2zM78 30h3v3h-3zM7 30h2v2H7z" />
          <path d="M23 16v-3h5v-2h6v2h5v1h8v-1h7v-2h4V9h7v2h5v2h3v3z" opacity=".8" />
        </g>
      )}
    </svg>
  );
}
export function BackgroundSection() {
  const ts = useT(SETTINGS);
  const [effect, setEffect] = useState<BackgroundEffect | null>(null);
  useEffect(() => observeBackground(setEffect), []);
  const names: Record<BackgroundEffect, string> = {
    none: ts("backgroundOff"),
    particles: ts("backgroundParticles"),
    snowing: ts("backgroundSnow"),
  };
  return (
    <div className="flex flex-col gap-2">
      <div
        role="group"
        aria-label={ts("background")}
        className={`${HIGHLIGHT.group} grid max-w-md grid-cols-3 gap-2`}
      >
        {BACKGROUND_EFFECTS.map((option) => (
          <Button
            key={option}
            size="small"
            variant="choice"
            selected={effect === option}
            data-background-pick={option}
            onClick={() => applyBackgroundEffect(option)}
          >
            <span className="flex min-w-0 flex-col items-center gap-2">
              <BackgroundPreview effect={option} />
              <span className="whitespace-normal break-words">{names[option]}</span>
            </span>
          </Button>
        ))}
      </div>
      <span aria-live="polite" className="text-xs leading-relaxed text-ink-2">
        {ts(
          effect === "particles"
            ? "particlesHint"
            : effect === "snowing"
              ? "snowHint"
              : "backgroundHint",
        )}
      </span>
    </div>
  );
}
