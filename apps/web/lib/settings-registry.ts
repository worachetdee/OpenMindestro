import type { PixelIconName } from "./pixelicons";
import { SETTINGS_NAV } from "@/locales/settings-navigation";
import { TAB_LABELS } from "@/locales/settings";
import { KEYS } from "@/locales/providers";
import { AI } from "@/locales/inference";
import { LOCAL } from "@/locales/local";
import type { Msg } from "./i18n";
export const SETTINGS_PAGES = [
  {
    id: "general",
    icon: "settings",
    label: SETTINGS_NAV.general,
    terms: "language date time sidebar landing",
  },
  {
    id: "appearance",
    icon: "appearance",
    label: TAB_LABELS.appearance!,
    terms: "dark light dim paper mono typography font theme background snowing particles",
  },
  {
    id: "profile",
    icon: "userMan",
    label: {
      en: "Name & avatar",
      ja: "名前とアイコン",
      th: "ชื่อและอวตาร",
      zh: "名称与头像",
      zht: "名稱與頭像",
    },
    terms: "local profile",
  },
  {
    id: "models",
    icon: "wand",
    label: AI.title,
    terms: "ai assistant chat local model on device gguf writing browser smollm2",
  },
  {
    id: "providers",
    icon: "lock",
    label: KEYS.title,
    terms: "ai chat api keys byok provider openai claude anthropic grok xai deepseek",
  },
  {
    id: "apps",
    icon: "tasks",
    label: { en: "Apps", ja: "アプリ", th: "แอป", zh: "应用", zht: "應用程式" },
    terms: "tasks calendar chat visibility reminders",
  },
  {
    id: "shortcuts",
    icon: "menu",
    label: {
      en: "Keyboard shortcuts",
      ja: "ショートカット",
      th: "แป้นพิมพ์ลัด",
      zh: "快捷键",
      zht: "快速鍵",
    },
    terms: "hotkeys commands keyboard",
  },
  {
    id: "data",
    icon: "vault",
    label: {
      en: "Data & recovery",
      ja: "データと復旧",
      th: "ข้อมูลและการกู้คืน",
      zh: "数据与恢复",
      zht: "資料與復原",
    },
    terms: "import export backup restore recovery draft password markdown archive storage files",
  },
  { id: "trash", icon: "trash", label: LOCAL.trash, terms: "restore delete empty" },
  {
    id: "help",
    icon: "info",
    label: {
      en: "Help & about",
      ja: "ヘルプ・概要",
      th: "ความช่วยเหลือ",
      zh: "帮助与关于",
      zht: "說明與關於",
    },
    terms:
      "tour tutorial offline privacy storage version creator credits Worachet Deeyai LinkedIn GitHub",
  },
] as const satisfies readonly { id: string; icon: PixelIconName; label: Msg; terms: string }[];
export type Topic = (typeof SETTINGS_PAGES)[number]["id"];
export const setting = (key: string) => SETTINGS_PAGES.find((page) => page.id === key);
export const shortcuts = [
  ["K", "keysSearch"],
  ["N", "keysNote"],
  ["Shift K", "keysTask"],
  ["Shift G", "keysGoal"],
  [",", "keysSettings"],
  ["S", "keysSave"],
  ["B", "keysBold"],
  ["I", "keysItalic"],
  ["Z", "keysUndo"],
  ["Shift Z", "keysRedo"],
] as const;
