import type { AgendaRequest, AgendaView } from "./agenda-request";
import { weekdayToken } from "./agenda-time";
const day =
  "(?:today|tomorrow|(?:the )?day after tomorrow|yesterday|this week|next week|" + weekdayToken + ")";
const part = "(?:morning|afternoon|evening)";
const englishDay = new RegExp(
  "^(?:(?:on |for )?" + day + "(?: " + part + ")?|(?:this |the |in the )?" + part + "|tonight)$",
  "u",
);
const otherDays = [
  /^(?:今日|きょう|明日|あした|明後日|昨日|今週|来週)(?:の?(?:午前|午後|夜))?(?:は|も)?$/u,
  /^(?:แล้ว)?(?:พรุ่งนี้|วันนี้|เมื่อวาน|มะรืน(?:นี้)?|สัปดาห์นี้|สัปดาห์หน้า)(?:(?:ตอน|ช่วง)?(?:เช้า|บ่าย|เย็น))?(?:ล่ะ|ละ|หละ)?$/u,
  /^(?:那)?(?:明天|今天|昨天|后天|後天|本周|本週|下周|下週)(?:上午|下午|晚上)?(?:呢)?$/u,
];
export function refinement(q: string) {
  const short = q
    .replace(/^(?:(?:and|how about|what about|just|only|then|now|ok|okay)[, ]+)+/u, "")
    .replace(/ please$/u, "");
  if (englishDay.test(short) || otherDays.some((pattern) => pattern.test(q))) return "date";
  if (/^(?:meetings?|tasks?|events?|overdue)$/u.test(short)) return "category";
  if (/^(?:shorter|more|all of them)$/u.test(short)) return "length";
}
export function priorView(prior: AgendaRequest, changingDay: boolean): AgendaView | undefined {
  if (
    changingDay &&
    (prior.view === "open" ||
      prior.view === "overdue" ||
      prior.view === "undated" ||
      prior.view === "later")
  )
    return "tasks";
  return prior.view;
}
