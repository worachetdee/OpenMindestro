const quantity =
  /\b(?:(\d+(?:\.\d+)?|one|two|three|four|an?)[ -]?(hours?|hrs?|h|minutes?|mins?)(?:\s+(?:and )?(\d+)[ -]?(?:minutes?|mins?))?|half(?: an?)?[ -]hour|a quarter of an hour)\b/gi;
const numbers: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4 };
export function durationIn(text: string) {
  const matches = Array.from(text.matchAll(quantity));
  if (!matches.length) return undefined;
  const match = matches[0]!;
  const [words, count, unit, rest] = match;
  if (matches.length !== 1 || /[+\-.\d/]\s*$/.test(text.slice(0, match.index))) return null;
  const hours = /^h/i.test(unit ?? "");
  if (rest && (!hours || Number(rest) >= 60 || count?.includes("."))) return null;
  const minutes = count
    ? (numbers[count.toLowerCase()] ?? Number(count)) * (hours ? 60 : 1) + Number(rest ?? 0)
    : /^half/i.test(words)
      ? 30
      : 15;
  if (!Number.isInteger(minutes) || minutes <= 0 || minutes > 1440) return null;
  return { words, minutes, index: match.index! };
}
export function clockMinute(value: string) {
  if (value === "noon") return 720;
  if (value === "midnight") return 0;
  const clock = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/u.exec(value.trim());
  if (!clock) return;
  const h = Number(clock[1]),
    m = Number(clock[2] ?? 0);
  if (m > 59 || (clock[3] ? h < 1 || h > 12 : h > 23 || !clock[2])) return;
  return (clock[3] ? (h % 12) + (clock[3] === "pm" ? 12 : 0) : h) * 60 + m;
}
export function clockSpan(q: string) {
  const span =
    /\b(?:from|between) (noon|midnight|\d{1,2}(?::\d{2})?\s*(?:am|pm)?)\s*(?:to|and|until|[-–])\s*(noon|midnight|\d{1,2}(?::\d{2})?\s*(?:am|pm)?)\b/iu.exec(
      q,
    );
  if (!span) return;
  const left = span[1]!.trim().toLowerCase(),
    right = span[2]!.trim().toLowerCase();
  const meridiem = /([ap]m)$/u.exec(right)?.[1];
  const start = clockMinute(
    meridiem && /^(?:[1-9]|1[0-2])(?::\d{2})?$/.test(left) ? left + meridiem : left,
  );
  const end = clockMinute(right);
  if (start === undefined || end === undefined || end <= start) return null;
  return { words: span[0], minute: start, duration: end - start };
}
type TimedEvent = {
  at: number | null;
  end: number | null;
};
const minuteMs = 60000;
export function* calendarGaps(events: readonly TimedEvent[], start: number, end: number) {
  let cursor = Math.ceil(start / minuteMs) * minuteMs;
  const limit = Math.floor(end / minuteMs) * minuteMs;
  for (const event of events) {
    if (cursor >= limit) return;
    if (event.at === null || event.end === null || event.end <= cursor || event.end <= event.at)
      continue;
    if (event.at >= limit) break;
    const until = Math.floor(event.at / minuteMs) * minuteMs;
    if (until > cursor) yield { start: cursor, end: until };
    cursor = Math.ceil(event.end / minuteMs) * minuteMs;
  }
  if (cursor < limit) yield { start: cursor, end: limit };
}
export function* openingOptions(
  events: readonly TimedEvent[],
  start: number,
  end: number,
  minutes?: number,
) {
  if (minutes !== undefined && (!Number.isInteger(minutes) || minutes <= 0)) return;
  for (const gap of calendarGaps(events, start, end)) {
    if (minutes === undefined) yield gap;
    else if (gap.end - gap.start >= minutes * minuteMs)
      yield { start: gap.start, end: gap.start + minutes * minuteMs };
  }
}
export function firstOpening(
  events: readonly TimedEvent[],
  start: number,
  end: number,
  minutes: number,
) {
  return openingOptions(events, start, end, minutes).next().value ?? null;
}
