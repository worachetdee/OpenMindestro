import type { Msg } from "@/lib/i18n";
export const BELL = {
  open: {
    en: "Notifications",
    ja: "通知",
    th: "การแจ้งเตือน",
    zh: "通知",
    zht: "通知",
  },
  heading: {
    en: "For You",
    ja: "あなたへ",
    th: "สำหรับคุณ",
    zh: "为你",
    zht: "為你",
  },
  empty: {
    en: "Nothing needs you.",
    ja: "対応が必要なものはありません。",
    th: "ไม่มีอะไรต้องจัดการ",
    zh: "没有需要你处理的事。",
    zht: "沒有需要你處理的事。",
  },
  dismiss: {
    en: "Dismiss",
    ja: "却下",
    th: "ไม่สนใจ",
    zh: "忽略",
    zht: "忽略",
  },
} satisfies Record<string, Msg>;
