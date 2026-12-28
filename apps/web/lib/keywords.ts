export interface ShelfChip {
  word: string;
  count: number;
  tagged: boolean;
  ids: ReadonlySet<string>;
}
const STOP = new Set(
  (
    "the and for with that this from have has was were are but not you your " +
    "our their they them then than when what where which while will would " +
    "could should there here about into over under after before between just " +
    "like some more most much many very also been being both each only same " +
    "such because through during without within upon these those does done " +
    "doing every never always might must shall out off all any can had did " +
    "who whom how why one two too own into onto still even again really " +
    "thing things note notes today make made need want going"
  ).split(" "),
);
const WORD = /[a-z][a-z0-9'-]{3,}/g;
function words(text: string): Set<string> {
  const found = new Set<string>();
  for (const hit of text.toLowerCase().matchAll(WORD)) {
    if (!STOP.has(hit[0])) found.add(hit[0]);
  }
  return found;
}
export function shelfChips(
  notes: {
    id: string;
    title: string;
    content_md: string;
    tags: string[];
  }[],
  keywordCap = 12,
): ShelfChip[] {
  const tagIds = new Map<string, Set<string>>();
  const wordIds = new Map<string, Set<string>>();
  for (const n of notes) {
    for (const t of new Set(n.tags.map((tag) => tag.toLowerCase()))) {
      (tagIds.get(t) ?? tagIds.set(t, new Set()).get(t)!).add(n.id);
    }
    for (const w of words(`${n.title}\n${n.content_md}`)) {
      (wordIds.get(w) ?? wordIds.set(w, new Set()).get(w)!).add(n.id);
    }
  }
  const byCount = (a: ShelfChip, b: ShelfChip) => b.count - a.count || a.word.localeCompare(b.word);
  const tags = [...tagIds]
    .map(([word, ids]) => ({ word, count: ids.size, tagged: true, ids }))
    .sort(byCount);
  const mined = [...wordIds]
    .filter(([w, ids]) => ids.size >= 2 && !tagIds.has(w))
    .map(([word, ids]) => ({ word, count: ids.size, tagged: false, ids }))
    .sort(byCount);
  return [...tags, ...mined.slice(0, keywordCap)];
}
