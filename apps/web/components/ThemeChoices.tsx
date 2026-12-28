"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { HIGHLIGHT } from "@/lib/ui";
import { applyTheme, currentTheme, THEME_CHOICES, type ThemeChoice } from "@/lib/theme";
import { useT } from "@/lib/i18n";
import { SETTINGS } from "@/locales/settings";
export function ThemeChoices({ size = "small" }: { size?: "small" | "regular" }) {
  const t = useT(SETTINGS);
  const [theme, setTheme] = useState<ThemeChoice | null>(null);
  useEffect(() => {
    const read = () => setTheme(currentTheme());
    read();
    const observer = new MutationObserver(read);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "data-dim"],
    });
    return () => observer.disconnect();
  }, []);
  return (
    <div role="group" aria-label={t("theme")} className={`${HIGHLIGHT.group} flex flex-wrap gap-1`}>
      {THEME_CHOICES.map((value) => (
        <Button
          key={value}
          size={size}
          variant="choice"
          selected={theme === value}
          data-theme-toggle={value}
          onClick={() => applyTheme(value)}
        >
          {t(value)}
        </Button>
      ))}
    </div>
  );
}
