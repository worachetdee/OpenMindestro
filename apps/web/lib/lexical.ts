const segmenter = new Intl.Segmenter("en", { granularity: "word" });
const STOP = new Set(
  (
    "a an and are as at be but by for from has have i if in into is it its " +
    "of on or that the this to was we what when where which who will with " +
    "you your not no so do does did done than then there they them " +
    "する した して ある いる なる こと もの ため よう です ます 日 月 年 時 " +
    "的 了 是 在 和 ที่ และ ของ ใน เป็น ได้ ให้"
  ).split(" "),
);
export function lexicalTokens(text: string): string[] {
  const normalized = text.normalize("NFKC").toLowerCase();
  if (/^[\x00-\x7f]*$/.test(normalized)) {
    return normalized.split(/[^a-z0-9]+/).filter((word) => word.length > 1 && !STOP.has(word));
  }
  return Array.from(segmenter.segment(normalized))
    .filter((part) => part.isWordLike)
    .map((part) => part.segment)
    .filter((word) => (word.length > 1 || /\p{Ideographic}/u.test(word)) && !STOP.has(word));
}
