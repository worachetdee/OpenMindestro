import type { Msg } from "@/lib/i18n";
export const HIT_KINDS: Record<string, Msg> = {
  text: { en: "text", ja: "語句", th: "ข้อความ", zh: "文本", zht: "文字" },
  go: { en: "go", ja: "移動", th: "ไป", zh: "前往", zht: "前往" },
  do: { en: "do", ja: "実行", th: "ทำ", zh: "执行", zht: "執行" },
};
export const PALETTE = {
  placeholder: {
    en: "Search notes, views, actions…",
    ja: "ノート・ビュー・操作を検索…",
    th: "ค้นหาโน้ต มุมมอง และคำสั่ง…",
    zh: "搜索笔记、视图和操作…",
    zht: "搜尋筆記、檢視和操作…",
  },
  ariaSearch: {
    en: "Search everything",
    ja: "すべてを検索",
    th: "ค้นหาทุกอย่าง",
    zh: "搜索所有内容",
    zht: "搜尋所有內容",
  },
  nothingFound: {
    en: "Nothing found",
    ja: "見つかりません",
    th: "ไม่พบอะไรเลย",
    zh: "未找到结果",
    zht: "未找到結果",
  },
} satisfies Record<string, Msg>;
export const COMMANDS: Record<string, Msg> = {
  "go-chat": {
    en: "Go to Chat",
    ja: "チャットへ移動",
    th: "ไปที่แชท",
    zh: "前往聊天",
    zht: "前往聊天",
  },
  "go-notes": {
    en: "Go to Notes",
    ja: "ノートへ移動",
    th: "ไปที่โน้ต",
    zh: "前往笔记",
    zht: "前往筆記",
  },
  "go-mind": {
    en: "Go to Mind",
    ja: "マインドへ移動",
    th: "ไปที่มายด์สเปซ",
    zh: "前往 Mind",
    zht: "前往 Mind",
  },
  "go-settings": {
    en: "Open Settings",
    ja: "設定を開く",
    th: "เปิดการตั้งค่า",
    zh: "打开设置",
    zht: "開啟設定",
  },
  "do-new-note": {
    en: "New Note",
    ja: "新しいノート",
    th: "โน้ตใหม่",
    zh: "新建笔记",
    zht: "新增筆記",
  },
  "do-theme-dark": {
    en: "Switch to Dark Theme",
    ja: "ダークテーマに切り替え",
    th: "เปลี่ยนเป็นธีมมืด",
    zh: "切换到深色主题",
    zht: "切換到深色主題",
  },
  "do-theme-dim": {
    en: "Switch to Dim Theme",
    ja: "ディムテーマに切り替え",
    th: "เปลี่ยนเป็นธีมสลัว",
    zh: "切换到暗灰主题",
    zht: "切換到暗灰主題",
  },
  "do-theme-light": {
    en: "Switch to Light Theme",
    ja: "ライトテーマに切り替え",
    th: "เปลี่ยนเป็นธีมสว่าง",
    zh: "切换到浅色主题",
    zht: "切換到淺色主題",
  },
};
