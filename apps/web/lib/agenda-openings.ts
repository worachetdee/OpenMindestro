import { clockSpan, durationIn, openingOptions } from "./agenda-interval";
import { requestedSlot, weekdayPattern } from "./agenda-time";
import type { AgendaPart } from "./agenda-request";
import type { AgendaData, AgendaItem } from "./agenda-data";
export type OpeningSearch = {
  kind: "openings";
  fit?: number;
  range?: {
    minute: number;
    duration: number;
  };
};
const when =
  /^(?:(?:when|what (?:time|times)) (?:am i|are we|is my calendar) (?:free|available|open)|when do (?:i|we) have (?:free )?time|(?:am i|are we|is my calendar) (?:free|available|open)|(?:what(?:'s| is)|show(?: me)?) (?:my )?(?:availability|(?:my )?next (?:opening|free slot))|(?:show(?: me)?|find(?: me)?|any) (?:my )?(?:free time|(?:open|free) slots?|openings?|gaps?))$/u;
const find =
  /^(?:(?:find|show)(?: me| us)?|do (?:i|we) have(?: time for| room for)?|is there (?:room|time|space) for|(?:can|could) (?:i|we) (?:fit|squeeze)(?: in)?|(?:when )?can (?:i|we) (?:fit|squeeze)(?: in)?|(?:am i|are we) free for) (?:an? )?@(?: (?:call|meeting|catch-up|appointment|window|slot|gap|break|of free time|of focus time))?(?: in)?$/u;
const localFree = [
  /^(?:วันนี้|พรุ่งนี้|มะรืน(?:นี้)?|สัปดาห์นี้|สัปดาห์หน้า)?(?:(?:ช่วง|ตอน)?(?:เช้า|บ่าย|เย็น))?(?:ฉัน|ผม|เรา)?(?:ว่าง(?:กี่โมง|ตอนไหน|ช่วงไหน|เมื่อไหร่|ไหม)|มีเวลา(?:ว่าง)?(?:ตอนไหน|ช่วงไหน|ไหม)|มีช่วงไหนว่าง)(?:บ้าง)?(?:ครับ|คะ|ค่ะ)?$/u,
  /^(?:今日|明日|明後日|今週|来週)?(?:の?(?:午前|午後|夜))?(?:は|の)?(?:いつ空いて(?:い)?る|空いて(?:い)?る時間(?:は|帯は|を教えて)?|空き時間(?:は|を教えて)?|いつ空いていますか)$/u,
  /^(?:我)?(?:今天|明天|后天|後天|本周|本週|下周|下週)?(?:上午|下午|晚上)?(?:我)?(?:(?:什么时间|什麼時間|什么时候|什麼時候|几点|幾點)有空|有空吗|有空嗎|有哪些空闲时间|有哪些空閒時間)$/u,
];
export function openingQuestion(q: string):
  | OpeningSearch
  | {
      kind: "clarify";
    }
  | undefined {
  if (localFree.some((pattern) => pattern.test(q.replace(/\s/g, "")))) return { kind: "openings" };
  if (
    !/\b(?:free|available|availability|openings?|open|find|time|minutes?|mins?|hours?|hrs?|gap|slots?|fit|squeeze)\b/u.test(
      q,
    )
  )
    return;
  const span = clockSpan(q);
  const amount = durationIn(q);
  if (span && !amount && /^(?:am i|are we|is my calendar) /u.test(q)) return;
  let words = q.replace(/^(?:(?:can you|could you|please) )+/u, "").replace(/ please$/u, "");
  if (span) words = words.replace(span.words, " ");
  if (amount) words = words.replace(amount.words, "@");
  words = words
    .replace(weekdayPattern, "#")
    .replace(/(?:\bon )?#/u, " ")
    .replace(
      /\b(?:(?:on |for )?(?:(?:the )?day after tomorrow|today|tonight|tomorrow|(?:this|next) week))\b/u,
      " ",
    )
    .replace(/\b(?:this |in the )?(?:morning|afternoon|evening)\b/u, " ")
    .replace(/\s+/gu, " ")
    .trim();
  if (!(amount ? find : when).test(words)) return;
  if (amount === null || span === null) return { kind: "clarify" };
  return {
    kind: "openings",
    fit: amount?.minutes,
    range: span ? { minute: span.minute, duration: span.duration } : undefined,
  };
}
export function revisedDuration(q: string) {
  const length = q
    .replace(/^(?:how about |what about |and |try |make (?:that|it) )/u, "")
    .replace(/ instead$/u, "");
  const amount = durationIn(length);
  return amount && amount.words === length ? amount.minutes : undefined;
}
const defaults = { day: [9, 17], morning: [9, 12], afternoon: [12, 17], evening: [17, 22] } as const;
export function availableTime(
  search: OpeningSearch,
  part: AgendaPart | undefined,
  window: AgendaData["window"],
  events: AgendaItem[],
) {
  const [startHour, endHour] = defaults[part ?? "day"];
  const range = search.range ?? { minute: startHour * 60, duration: (endHour - startHour) * 60 };
  const slots: {
    start: number;
    end: number;
  }[] = [];
  let bounds,
    elapsed = true;
  for (let day = window.from, n = 0; day < window.until && n < 7; n++) {
    const period = requestedSlot(day, { kind: "at", ...range });
    if (!period) return null;
    bounds ??= period;
    if (period.end > window.now) {
      elapsed = false;
      for (const option of openingOptions(
        events,
        Math.max(period.start, window.now),
        period.end,
        search.fit,
      ))
        slots.push(option);
    }
    const d = new Date(day);
    day = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
  }
  return bounds ? { bounds, slots, elapsed } : null;
}
