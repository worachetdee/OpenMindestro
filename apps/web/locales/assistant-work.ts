import type { Msg } from "@/lib/i18n";
export const WORK = {
  day: {
    en: "What’s on my plate today?",
    ja: "今日の予定は？",
    th: "วันนี้ฉันมีอะไรต้องทำบ้าง",
    zh: "今天我有什么安排？",
    zht: "今天我有什麼安排？",
  },
  home: {
    en: "What can I help with?",
    ja: "何をお手伝いしましょうか？",
    th: "ให้ช่วยอะไรดี",
    zh: "需要我帮什么？",
    zht: "需要我幫什麼？",
  },
  placeholder: {
    en: "Ask a question or give me a task",
    ja: "質問や依頼を入力",
    th: "ถามหรือสั่งงานได้เลย",
    zh: "提问或交代任务",
    zht: "提問或交代任務",
  },
  activity: { en: "Activity", ja: "アクティビティ", th: "กิจกรรม", zh: "动态", zht: "動態" },
  applied: {
    en: "Applied and verified",
    ja: "適用と確認が完了しました",
    th: "นำไปใช้และตรวจสอบแล้ว",
    zh: "已应用并验证",
    zht: "已套用並驗證",
  },
  pending: { en: "Needs review", ja: "確認待ち", th: "รอตรวจสอบ", zh: "待确认", zht: "待確認" },
  undone: { en: "Undone", ja: "元に戻しました", th: "เลิกทำแล้ว", zh: "已撤销", zht: "已復原" },
  close: { en: "Close", ja: "閉じる", th: "ปิด", zh: "关闭", zht: "關閉" },
  localOnly: { en: "On this device", ja: "この端末", th: "บนอุปกรณ์นี้", zh: "在本机", zht: "在本機" },
} satisfies Record<string, Msg>;
