import { extractTags, normFolder, normTitle } from "../corpus";
import { importDigest } from "../importplan";
import { sparkTerms } from "./terms";
export type Entry = {
  id: string;
  title: string;
  folder: string | null;
  day: string | null;
  updated_at: number;
};
export type IndexRow = {
  revision: number;
  tags: string[];
  terms: string[];
  digest: string | null;
  hidden: string[];
};
export type IndexedNote = Entry & IndexRow;
export type Topic = {
  folder: string;
  notes: IndexedNote[];
};
export type Connection = {
  source: IndexedNote;
  target: IndexedNote;
  words: string[];
  linked: boolean;
};
export type ReviewPlan = {
  ids: ReadonlySet<string>;
  topics: Topic[];
  copies: IndexedNote[][];
  connections: Connection[];
  folders: string[];
};
export const EMPTY_PLAN: ReviewPlan = {
  ids: new Set(),
  topics: [],
  copies: [],
  connections: [],
  folders: [],
};
export const MAX_TEXT = 200000;
export const BATCH = 12;
export const GROUP_SIZE = 50;
const generic = new Set(
  "http https com png jpg jpeg html md attachment attachments image images todo tasks task done daily meeting draft template untitled".split(
    " ",
  ),
);
const useful = (term: string) => term.length <= 48 && /\p{L}/u.test(term) && !generic.has(term);
export function indexNote(revision: number, text: string, length: number): IndexRow {
  const excerpt = text
    .slice(0, 4096)
    .replace(/```[\s\S]*?(?:```|$)|https?:\/\/\S+|!\[[^\]]*\]\([^)]*\)/gu, " ");
  const tags = extractTags(excerpt).filter(useful).slice(0, 6);
  const terms = [...sparkTerms(excerpt)].filter(useful).slice(0, 32);
  return {
    revision,
    tags,
    terms,
    hidden: [],
    digest: length <= MAX_TEXT && text.trim().length >= 16 ? importDigest(text) : null,
  };
}
export function decodeIndex(raw: string | null, revision: number): IndexRow | null {
  if (!raw || raw.length > 16384) return null;
  try {
    const value = JSON.parse(raw);
    const list = (v: unknown, max: number, length: number) =>
      Array.isArray(v) &&
      v.length <= max &&
      v.every((key) => typeof key === "string" && key.length > 0 && key.length <= length);
    return value?.revision === revision &&
      list(value.tags, 6, 48) &&
      list(value.terms, 32, 48) &&
      list(value.hidden, 64, 160) &&
      (value.digest === null ||
        (typeof value.digest === "string" && /^[0-9a-f]{64}$/.test(value.digest)))
      ? { revision, tags: value.tags, terms: value.terms, digest: value.digest, hidden: value.hidden }
      : null;
  } catch {
    return null;
  }
}
export function validDestination(folder: string): boolean {
  return (
    Boolean(folder) &&
    folder.length <= 128 &&
    normFolder(folder) === folder &&
    !folder.split("/").some((part) => part.startsWith(".")) &&
    !/^(templates|tutorial)(\/|$)/i.test(folder)
  );
}
const folderLabel = (term: string) => term.replace(/^[a-z]/, (c) => c.toUpperCase());
function add<T>(map: Map<string, T[]>, key: string, item: T) {
  const items = map.get(key);
  if (items) items.push(item);
  else map.set(key, [item]);
}
export async function planReview(
  notes: IndexedNote[],
  declared: string[],
  links: Map<string, Set<string>>,
  yieldWork: () => Promise<void>,
): Promise<ReviewPlan> {
  const terms = new Map<string, IndexedNote[]>(),
    copies = new Map<string, IndexedNote[]>();
  const folderNames = new Map<string, string>();
  const folders = [...new Set([...declared, ...notes.flatMap((n) => (n.folder ? [n.folder] : []))])]
    .filter(validDestination)
    .sort();
  for (const folder of folders) folderNames.set(normTitle(folder), folder);
  const byTitle = new Map<string, number>();
  for (const [i, note] of notes.entries()) {
    if (i && i % 250 === 0) await yieldWork();
    const title = normTitle(note.title);
    byTitle.set(title, (byTitle.get(title) ?? 0) + 1);
    if (note.digest && !note.hidden.includes("copy")) add(copies, note.digest, note);
    for (const word of note.terms) add(terms, word, note);
  }
  const topics = new Map<string, IndexedNote[]>();
  const related: (Connection & {
    score: number;
  })[] = [];
  const maxPostings = Math.min(32, Math.max(6, Math.ceil(notes.length / 4)));
  for (const [i, note] of notes.entries()) {
    if (i && i % 64 === 0) await yieldWork();
    const candidates = new Map<IndexedNote, string[]>();
    for (const word of note.terms) {
      const group = terms.get(word)!;
      if (group.length > maxPostings || group.length < 2) continue;
      for (const other of group) {
        if (other === note || (note.digest && note.digest === other.digest)) continue;
        const words = candidates.get(other);
        if (words) words.push(word);
        else candidates.set(other, [word]);
      }
    }
    let best: string[] = [];
    for (const [other, words] of candidates) {
      if (words.length < 2 && !note.tags.some((tag) => other.tags.includes(tag))) continue;
      if (words.length > best.length) best = words;
      if (note.id >= other.id || note.hidden.includes("pair:" + other.id)) continue;
      const score = words.length / Math.sqrt(note.terms.length * other.terms.length);
      if (score <= 0.02) continue;
      const source = note,
        target = other;
      const linked =
        links.get(source.id)?.has(normTitle(target.title)) ||
        links.get(target.id)?.has(normTitle(source.title));
      related.push({ source, target, words: words.slice(0, 4), linked: !!linked, score });
    }
    if (related.length > 100) {
      related.sort((a, b) => b.score - a.score);
      related.length = 24;
    }
    if (note.folder !== null || note.day || note.hidden.includes("folder")) continue;
    const label =
      note.tags.find(validDestination) ??
      best.find((w) => folderNames.has(w)) ??
      best.filter(validDestination).sort((a, b) => b.length - a.length)[0];
    if (!label) continue;
    const folder = folderNames.get(label) ?? folderLabel(label);
    if (validDestination(folder)) add(topics, folder, note);
  }
  const largest = (a: IndexedNote[], b: IndexedNote[]) => b.length - a.length;
  return {
    ids: new Set(notes.map((n) => n.id)),
    folders,
    topics: [...topics]
      .sort((a, b) => largest(a[1], b[1]))
      .map(([folder, notes]) => ({ folder, notes })),
    copies: [...copies.values()].filter((group) => group.length > 1).sort(largest),
    connections: related
      .sort((a, b) => b.score - a.score)
      .slice(0, 24)
      .map(({ source, target, words, linked }) => ({
        source,
        target,
        words,
        linked: linked || byTitle.get(normTitle(target.title)) !== 1,
      })),
  };
}
