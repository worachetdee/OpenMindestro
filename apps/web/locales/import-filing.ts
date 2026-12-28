import type { Msg } from "@/lib/i18n";
export const IMPORT_FILING = {
  all: { en: "Select all", ja: "すべて選択", th: "เลือกทั้งหมด", zh: "全选", zht: "全選" },
  clear: { en: "Clear", ja: "選択を解除", th: "ล้าง", zh: "清除", zht: "清除" },
} satisfies Record<string, Msg>;
