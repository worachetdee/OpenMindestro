"use client";
import { Button } from "@/components/ui/Button";
import { HIGHLIGHT } from "@/lib/ui";
import { useEffect, useRef, useState } from "react";
import { HTML_LANG, setLang, useLang, useLangList, useT } from "@/lib/i18n";
import { SETTINGS } from "@/locales/settings";
import { BetaBadge } from "@/components/ui/BetaBadge";
export function LanguageChoices({
  size = "small",
  describedBy,
  allowMore = false,
}: {
  size?: "small" | "regular";
  describedBy?: string;
  allowMore?: boolean;
}) {
  const lang = useLang();
  const [more, setMore] = useState(false);
  const languages = useLangList(more);
  const group = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (more) group.current?.querySelector<HTMLButtonElement>("[data-preview-language]")?.focus();
  }, [more]);
  const t = useT(SETTINGS);
  return (
    <div
      ref={group}
      role="group"
      aria-label={t("language")}
      aria-describedby={describedBy}
      className={`${HIGHLIGHT.group} flex flex-wrap gap-1`}
    >
      {languages.map((language) => (
        <Button
          key={language.code}
          size={size}
          variant="choice"
          selected={lang === language.code}
          data-lang-pick={language.code}
          data-preview-language={language.experimental || undefined}
          onClick={() => setLang(language.code, { allowPreview: allowMore })}
        >
          <span lang={HTML_LANG[language.code]}>{language.name}</span>
          {language.experimental && (
            <BetaBadge onWash={lang === language.code} label={t("langInDev")} />
          )}
        </Button>
      ))}
      {allowMore && languages.every((language) => !language.experimental) && (
        <Button
          size={size}
          variant="quiet"
          data-language-more
          aria-expanded={more}
          onClick={() => setMore(true)}
        >
          {t("moreLanguages")}
        </Button>
      )}
    </div>
  );
}
