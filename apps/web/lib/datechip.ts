export interface DateHit {
  from: number;
  to: number;
  ts: number;
  minutes: number | null;
  iso: boolean;
}
import {
  formatDate,
  formatTime,
  readDateFormat,
  readTimeFormat,
  type DateFormat,
} from "@/lib/datetime";
import { readLang } from "@/lib/i18n";
const MONTHS = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];
const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
export function noon(y: number, m: number, d: number): number {
  return new Date(y, m, d, 12).getTime();
}
export function isoOf(ts: number, minutes: number | null): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, "0");
  const day = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  if (minutes === null) return day;
  return `${day} ${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}
function readClock(raw: string): number | null {
  const hit = /^(\d{1,2}):(\d{2})\s*(am|pm)?$/i.exec(raw.trim());
  if (!hit) return null;
  let h = Number(hit[1]);
  const m = Number(hit[2]);
  if (!Number.isFinite(h) || !Number.isFinite(m) || m > 59) return null;
  const suffix = hit[3]?.toLowerCase();
  if (suffix === "pm" && h < 12) h += 12;
  if (suffix === "am" && h === 12) h = 0;
  if (h > 23) return null;
  return h * 60 + m;
}
export function readClockLoose(raw: string): number | null {
  const bare = raw.trim().toLowerCase().replace(/\s+/g, "");
  if (!bare) return null;
  const hit = /^(\d{1,2})(?::?(\d{1,2}))?(am|pm)?$/.exec(bare);
  if (!hit) return null;
  let h = Number(hit[1]);
  let m = hit[2] === undefined ? 0 : Number(hit[2]);
  if (hit[2] === undefined && hit[1] && hit[1].length > 2) return null;
  if (hit[2] === undefined && bare.replace(/(am|pm)$/, "").length > 2) return null;
  if (hit[3] === "pm" && h < 12) h += 12;
  if (hit[3] === "am" && h === 12) h = 0;
  if (h > 23 || m > 59) return null;
  return h * 60 + m;
}
export function readClockAny(raw: string): number | null {
  const bare = raw.trim().toLowerCase().replace(/\s+/g, "");
  const run = /^(\d{3,4})(am|pm)?$/.exec(bare);
  if (run?.[1]) {
    const digits = run[1];
    const h = Number(digits.slice(0, digits.length - 2));
    const m = Number(digits.slice(-2));
    if (h <= 23 && m <= 59) {
      const pm = run[2] === "pm" && h < 12 ? 12 : 0;
      return (h + pm) * 60 + m;
    }
    return null;
  }
  return readClockLoose(bare);
}
function realDay(y: number, m: number, d: number): boolean {
  if (m < 0 || m > 11 || d < 1 || d > 31) return false;
  const probe = new Date(y, m, d, 12);
  return probe.getMonth() === m && probe.getDate() === d;
}
function isoHits(text: string, out: DateHit[]): void {
  const re = /\b(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}:\d{2})(?:\s*(am|pm))?)?\b/gi;
  for (const hit of text.matchAll(re)) {
    const y = Number(hit[1]);
    const m = Number(hit[2]) - 1;
    const d = Number(hit[3]);
    if (!realDay(y, m, d)) continue;
    const clock = hit[4] ? readClock(`${hit[4]} ${hit[5] ?? ""}`) : null;
    out.push({
      from: hit.index,
      to: hit.index + hit[0].length,
      ts: noon(y, m, d),
      minutes: clock,
      iso: true,
    });
  }
}
function wordHits(text: string, now: Date, out: DateHit[]): void {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  const dayNames = DAYS.join("|");
  const monthNames = MONTHS.map((m) => `${m}|${m.slice(0, 3)}`).join("|");
  const re = new RegExp(
    String.raw`\b(?:` +
      String.raw`(today|tomorrow|yesterday)` +
      String.raw`|(?:(next|last)\s+(${dayNames}))` +
      String.raw`|(${dayNames})` +
      String.raw`|(?:(\d{1,2})\s+(${monthNames})(?:\s+(\d{4}))?)` +
      String.raw`|(?:(${monthNames})\s+(\d{1,2})(?:st|nd|rd|th)?(?:\s+(\d{4}))?)` +
      String.raw`)(?:\s+(?:at\s+)?(\d{1,2}:\d{2}(?:\s*(?:am|pm))?))?\b`,
    "gi",
  );
  for (const hit of text.matchAll(re)) {
    const [
      whole,
      plain,
      which,
      namedDay,
      bareDay,
      dayNum,
      monthWord,
      yearA,
      monthFirst,
      dayAfter,
      yearB,
      clockRaw,
    ] = hit;
    const minutes = clockRaw ? readClock(clockRaw) : null;
    let ts: number | null = null;
    if (plain) {
      const shift =
        plain.toLowerCase() === "tomorrow" ? 1 : plain.toLowerCase() === "yesterday" ? -1 : 0;
      ts = noon(today.getFullYear(), today.getMonth(), today.getDate() + shift);
    } else if (namedDay || bareDay) {
      const name = (namedDay ?? bareDay ?? "").toLowerCase();
      const want = DAYS.indexOf(name);
      if (want < 0) continue;
      const back = which?.toLowerCase() === "last";
      let step = (want - today.getDay() + 7) % 7;
      if (step === 0) step = 7;
      ts = noon(today.getFullYear(), today.getMonth(), today.getDate() + (back ? step - 7 : step));
    } else {
      const word = (monthWord ?? monthFirst ?? "").toLowerCase();
      const m = MONTHS.findIndex((n) => n === word || n.slice(0, 3) === word);
      const d = Number(dayNum ?? dayAfter);
      const y = Number(yearA ?? yearB ?? today.getFullYear());
      if (m < 0 || !realDay(y, m, d)) continue;
      ts = noon(y, m, d);
    }
    if (ts === null) continue;
    out.push({
      from: hit.index,
      to: hit.index + whole.length,
      ts,
      minutes,
      iso: false,
    });
  }
}
function numericHits(text: string, fmt: DateFormat, out: DateHit[]): void {
  if (fmt !== "dmy" && fmt !== "mdy") return;
  const re = /\b(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(?:at\s+)?(\d{1,2}:\d{2}(?:\s*(?:am|pm))?))?\b/gi;
  for (const hit of text.matchAll(re)) {
    const a = Number(hit[1]);
    const b = Number(hit[2]);
    const y = Number(hit[3]);
    const d = fmt === "dmy" ? a : b;
    const m = (fmt === "dmy" ? b : a) - 1;
    if (!realDay(y, m, d)) continue;
    out.push({
      from: hit.index,
      to: hit.index + hit[0].length,
      ts: noon(y, m, d),
      minutes: hit[4] ? readClock(hit[4]) : null,
      iso: false,
    });
  }
}
export function readDates(text: string, now: Date = new Date(), fmt: DateFormat = "auto"): DateHit[] {
  const out: DateHit[] = [];
  isoHits(text, out);
  wordHits(text, now, out);
  numericHits(text, fmt, out);
  out.sort((a, b) => a.from - b.from || (a.iso ? -1 : 1));
  const kept: DateHit[] = [];
  for (const hit of out) {
    const last = kept[kept.length - 1];
    if (last && hit.from < last.to) continue;
    kept.push(hit);
  }
  return kept;
}
import { Extension } from "@tiptap/core";
import { EV } from "@/lib/events";
import { Plugin, PluginKey, TextSelection } from "@tiptap/pm/state";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
const dateKey = new PluginKey("datechip");
export interface DateAsk extends DateHit {
  docFrom: number;
  docTo: number;
  x: number;
  y: number;
}
function docHits(doc: PMNode): (DateHit & {
  docFrom: number;
  docTo: number;
})[] {
  const now = new Date();
  const out: (DateHit & {
    docFrom: number;
    docTo: number;
  })[] = [];
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    const text = node.textBetween(0, node.content.size, undefined, "￼");
    if (text.length < 5) return false;
    const hits = readDates(text, now, readDateFormat());
    if (!hits.length) return false;
    for (const hit of hits) {
      out.push({
        ...hit,
        docFrom: pos + 1 + hit.from,
        docTo: pos + 1 + hit.to,
      });
    }
    return false;
  });
  return out;
}
function chipFace(
  hit: DateHit,
  onAsk: ((ask: DateAsk) => void) | null,
  docFrom: number,
  docTo: number,
): HTMLElement {
  const lang = readLang();
  const day = formatDate(hit.ts, lang, readDateFormat());
  const face =
    hit.minutes === null
      ? day
      : (() => {
          const d = new Date(hit.ts);
          d.setHours(Math.floor(hit.minutes / 60), hit.minutes % 60);
          return `${day} ${formatTime(d, lang, readTimeFormat())}`;
        })();
  const span = document.createElement("span");
  span.className = "datechip datechip-dressed";
  span.textContent = face;
  span.addEventListener("mousedown", (event) => {
    event.preventDefault();
    event.stopPropagation();
    onAsk?.({
      ...hit,
      docFrom,
      docTo,
      x: event.clientX,
      y: event.clientY,
    });
  });
  return span;
}
type ChipHit = DateHit & {
  docFrom: number;
  docTo: number;
};
interface ChipState {
  hits: ChipHit[];
  deco: DecorationSet;
}
function dress(doc: PMNode, hits: ChipHit[], onAsk: ((ask: DateAsk) => void) | null): DecorationSet {
  const found: Decoration[] = [];
  for (const hit of hits) {
    if (hit.iso) {
      found.push(
        Decoration.inline(hit.docFrom, hit.docTo, {
          class: "datechip-raw",
        }),
        Decoration.widget(hit.docFrom, () => chipFace(hit, onAsk, hit.docFrom, hit.docTo), { side: 1 }),
      );
    } else {
      found.push(
        Decoration.inline(hit.docFrom, hit.docTo, {
          class: hit.iso ? "datechip" : "dateoffer",
        }),
      );
    }
  }
  return DecorationSet.create(doc, found);
}
interface DateChipOptions {
  onAsk: (ask: DateAsk) => void;
}
export const DateChip = Extension.create<DateChipOptions>({
  name: "dateChip",
  priority: 1000,
  addOptions() {
    return { onAsk: () => {} };
  },
  addProseMirrorPlugins() {
    const options = this.options;
    const paint = (state: {
      doc: PMNode;
      selection: {
        from: number;
        to: number;
      };
    }): ChipState => {
      const hits = docHits(state.doc);
      return {
        hits,
        deco: dress(state.doc, hits, options.onAsk),
      };
    };
    return [
      new Plugin({
        key: dateKey,
        state: {
          init: (_config, state) => paint(state),
          apply: (tr, value: ChipState, _old, newState): ChipState =>
            tr.docChanged || tr.getMeta(dateKey) === "repaint" ? paint(newState) : value,
        },
        view(view) {
          const redress = () => {
            view.dispatch(view.state.tr.setMeta(dateKey, "repaint"));
          };
          window.addEventListener(EV.datetime, redress);
          return {
            destroy() {
              window.removeEventListener(EV.datetime, redress);
            },
          };
        },
        props: {
          decorations(state) {
            return (dateKey.getState(state) as ChipState).deco;
          },
          handleKeyDown(view, event) {
            const keys = ["Backspace", "Delete", "ArrowLeft", "ArrowRight"];
            if (!keys.includes(event.key)) return false;
            if (event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return false;
            const { selection } = view.state;
            if (!selection.empty) return false;
            const at = selection.from;
            const chips = (dateKey.getState(view.state) as ChipState).hits.filter((h) => h.iso);
            const inside = chips.find((h) => at > h.docFrom && at < h.docTo);
            const before = chips.find((h) => at === h.docTo);
            const after = chips.find((h) => at === h.docFrom);
            if (event.key === "Backspace") {
              const hit = inside ?? before;
              if (!hit) return false;
              view.dispatch(view.state.tr.delete(hit.docFrom, hit.docTo));
              return true;
            }
            if (event.key === "Delete") {
              const hit = inside ?? after;
              if (!hit) return false;
              view.dispatch(view.state.tr.delete(hit.docFrom, hit.docTo));
              return true;
            }
            const step = event.key === "ArrowLeft" ? (inside ?? before) : (inside ?? after);
            if (!step) return false;
            const seat = event.key === "ArrowLeft" ? step.docFrom : step.docTo;
            view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, seat)));
            return true;
          },
          handleClick(view, pos, event) {
            const hit = docHits(view.state.doc).find((h) => pos >= h.docFrom && pos <= h.docTo);
            if (!hit) return false;
            event.preventDefault();
            options.onAsk({ ...hit, x: event.clientX, y: event.clientY });
            return true;
          },
        },
      }),
    ];
  },
});
