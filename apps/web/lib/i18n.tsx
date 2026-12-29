"use client";
import { viewSettings } from "@/lib/view-settings";
import { macVersion } from "@/lib/runtime";

import { EV } from "@/lib/events";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
export const LANGS = [
  { code: "en", name: "English" },
  { code: "ja", name: "日本語" },
  { code: "th", name: "ไทย", experimental: true },
  { code: "zh", name: "简体中文", experimental: true },
  { code: "zht", name: "繁體中文", experimental: true },
] as const;
export type Lang = (typeof LANGS)[number]["code"];
export const HTML_LANG: Record<Lang, string> = {
  en: "en",
  ja: "ja",
  th: "th",
  zh: "zh-Hans",
  zht: "zh-Hant",
};
export interface Msg {
  en: string;
  ja?: string;
  th?: string;
  zh?: string;
  zht?: string;
  mac?: Record<Lang, string>;
}
export type Messages = Record<string, Msg>;
const KEY = "om-lang";
const PREVIEW_LANG_KEY = "om-preview-languages";
const EVENT = EV.lang;
function previewLanguagesOn(): boolean {
  return viewSettings.getItem(PREVIEW_LANG_KEY) === "yes";
}
const gated = (code: string): boolean =>
  LANGS.some((l) => l.code === code && "experimental" in l && l.experimental === true);
export function readLang(): Lang {
  if (typeof window === "undefined") return "en";
  const exp = previewLanguagesOn();
  const saved = viewSettings.getItem(KEY);
  if (saved && LANGS.some((l) => l.code === saved) && (exp || !gated(saved))) return saved as Lang;

  const preferences = navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const preference of preferences) {
    const nav = (preference || "").toLowerCase();
    const primary = nav.split("-")[0];
    if (primary === "en") return "en";
    if (primary === "ja") return "ja";
    if (exp) {
      if (primary === "th") return "th";
      if (primary === "zh") {
        const parts = nav.split("-");
        if (parts.includes("hant")) return "zht";
        if (parts.includes("hans")) return "zh";
        return parts.some((part) => ["tw", "hk", "mo"].includes(part)) ? "zht" : "zh";
      }
    }
  }
  return "en";
}
export function setLang(
  lang: Lang,
  options?: {
    allowPreview?: boolean;
  },
): void {
  if (options?.allowPreview && gated(lang)) viewSettings.setItem(PREVIEW_LANG_KEY, "yes");
  viewSettings.setItem(KEY, lang);
  document.documentElement.lang = HTML_LANG[lang];
  window.dispatchEvent(new CustomEvent(EVENT, { detail: lang }));
}
export function tr(msg: Msg, lang: Lang, vars?: Record<string, string | number>): string {
  let out = macVersion && msg.mac ? msg.mac[lang] : (msg[lang] ?? msg.en);
  if (vars) out = out.replace(/\{(\w+)\}/g, (hole, name) => (name in vars ? String(vars[name]) : hole));
  return out;
}
const LangContext = createContext<Lang>("en");
export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, set] = useState<Lang>("en");
  useEffect(() => {
    set(readLang());
    document.documentElement.lang = HTML_LANG[readLang()];
    const on = () => set(readLang());
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  return <LangContext.Provider value={lang}>{children}</LangContext.Provider>;
}
export function useLang(): Lang {
  return useContext(LangContext);
}
export function useLangList(revealPreview = false): readonly {
  code: Lang;
  name: string;
  experimental?: boolean;
}[] {
  const [exp, setExp] = useState(false);
  useEffect(() => {
    const sync = () => setExp(previewLanguagesOn());
    sync();
    window.addEventListener(EVENT, sync);
    return () => window.removeEventListener(EVENT, sync);
  }, []);
  return LANGS.filter((l) => revealPreview || exp || !("experimental" in l && l.experimental === true));
}
export function useT<M extends Messages>(messages: M) {
  const lang = useContext(LangContext);
  return useCallback(
    (key: keyof M, vars?: Record<string, string | number>) => {
      const msg = messages[key];
      if (!msg) return String(key);
      return tr(msg, lang, vars);
    },
    [lang, messages],
  );
}
