import type { Msg } from "@/lib/i18n";
export const WORK_STATUS = {
  open: { en: "Open", ja: "未完了", th: "เปิด", zh: "未完成", zht: "未完成" },
  done: { en: "Done", ja: "完了", th: "เสร็จ", zh: "完成", zht: "完成" },
} satisfies Record<string, Msg>;
