import type { Msg } from "@/lib/i18n";
export const SHELL = {
  newTask: {
    en: "New Task…",
    ja: "新しいタスク…",
    th: "งานใหม่…",
    zh: "新建任务…",
    zht: "新增任務…",
  },
  newGoal: {
    en: "New Goal…",
    ja: "新しいゴール…",
    th: "เป้าหมายใหม่…",
    zh: "新建目标…",
    zht: "新增目標…",
  },
  quickAddHint: {
    en: "Enter to add · esc to close",
    ja: "Enter で追加 · esc で閉じる",
    th: "Enter เพื่อเพิ่ม · esc เพื่อปิด",
    zh: "Enter 添加 · esc 关闭",
    zht: "Enter 新增 · esc 關閉",
  },
} satisfies Record<string, Msg>;
