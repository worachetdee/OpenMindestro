export function countSpacedWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}
const CJK_CHAR = /[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}ーｰ]/gu;
const SEA_RUN = /[\p{sc=Thai}\p{sc=Lao}\p{sc=Khmer}\p{sc=Myanmar}]+/gu;
const UNSPACED =
  /[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}ーｰ\p{sc=Thai}\p{sc=Lao}\p{sc=Khmer}\p{sc=Myanmar}]/u;
let segmenter: Intl.Segmenter | null | undefined;
export function countWords(text: string): number {
  if (!UNSPACED.test(text)) return countSpacedWords(text);
  if (segmenter === undefined) {
    const Seg = (
      Intl as {
        Segmenter?: typeof Intl.Segmenter;
      }
    ).Segmenter;
    segmenter = Seg ? new Seg(undefined, { granularity: "word" }) : null;
  }
  let n = 0;
  const rest = text
    .replace(CJK_CHAR, () => {
      n++;
      return " ";
    })
    .replace(SEA_RUN, (run) => {
      let words = 0;
      if (segmenter) for (const part of segmenter.segment(run)) if (part.isWordLike) words++;
      n += Math.max(1, segmenter ? words : Math.ceil(run.length / 4));
      return " ";
    });
  for (const token of rest.split(/\s+/)) if (/[\p{L}\p{N}]/u.test(token)) n++;
  return n;
}
export function snippet(
  md: string,
  max = 90,
  opts?: {
    dropHeadings?: boolean;
  },
): string {
  const source = opts?.dropHeadings ? md.replace(/^#.*$/gm, "") : md;
  return source
    .replace(/[#>*`\-\[\]()!_~]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}
export function excerpt(md: string, max = 480): string {
  return md
    .replace(/^\s*[-*+]\s+\[[ xX]\]\s+/gm, "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[#>*`\-\[\]()!_~|]/g, " ")
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n")
    .slice(0, max);
}
