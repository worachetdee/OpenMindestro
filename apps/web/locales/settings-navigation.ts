import type { Msg } from "@/lib/i18n";
export const SETTINGS_NAV = {
  workspace: { en: "Workspace", ja: "ワークスペース", th: "พื้นที่ทำงาน", zh: "工作区", zht: "工作區" },
  search: {
    en: "Search settings",
    ja: "設定を検索",
    th: "ค้นหาการตั้งค่า",
    zh: "搜索设置",
    zht: "搜尋設定",
  },
  clear: {
    en: "Clear search",
    ja: "検索をクリア",
    th: "ล้างการค้นหา",
    zh: "清除搜索",
    zht: "清除搜尋",
  },
  noMatches: {
    en: "No matching settings",
    ja: "該当する設定はありません",
    th: "ไม่พบการตั้งค่าที่ตรงกัน",
    zh: "没有匹配的设置",
    zht: "沒有符合的設定",
  },
  general: { en: "General", ja: "一般", th: "ทั่วไป", zh: "通用", zht: "一般" },
  data: {
    en: "Data & Recovery",
    ja: "データと復元",
    th: "ข้อมูลและการกู้คืน",
    zh: "数据与恢复",
    zht: "資料與復原",
  },
  about: {
    en: "Help & About",
    ja: "ヘルプとアプリ情報",
    th: "ช่วยเหลือและเกี่ยวกับ",
    zh: "帮助与关于",
    zht: "說明與關於",
  },
} satisfies Record<string, Msg>;
