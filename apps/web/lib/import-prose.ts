export function escapedAt(text: string, offset: number) {
  let start = offset;
  while (text[start - 1] === "\\") start--;
  return (offset - start) % 2 === 1;
}
function inline(text: string, rewrite: (text: string) => string) {
  if (!text.includes("![") || !text.includes("`")) return rewrite(text);
  const counts = new Map<number, number>();
  for (const [run] of text.matchAll(/`+/g)) counts.set(run.length, (counts.get(run.length) ?? 0) + 1);
  let start = 0,
    open = 0,
    result = "";
  for (const run of text.matchAll(/`+/g)) {
    const n = run[0].length;
    const remaining = counts.get(n)! - 1;
    counts.set(n, remaining);
    if (open) {
      if (open !== n) continue;
      result += text.slice(start, run.index + n);
      start = run.index + n;
      open = 0;
    } else if (remaining && !escapedAt(text, run.index)) {
      result += rewrite(text.slice(start, run.index));
      start = run.index;
      open = n;
    }
  }
  return result + rewrite(text.slice(start));
}
export function rewriteProse(markdown: string, rewrite: (text: string) => string) {
  if (!markdown.includes("![")) return markdown;
  if (!/[`~\t]|(?:^|[\r\n]) {4}/.test(markdown)) return rewrite(markdown);
  let fence = "",
    prose = 0,
    out = "",
    afterBlank = true;
  for (const match of markdown.matchAll(/([^\r\n]*)(?:\r\n?|\n|$)/g)) {
    const line = match[1]!;
    const marker = /^(?: {0,3}>)* {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    const blank = !line.trim();
    const indented: boolean = afterBlank && /^(?: {4}| {0,3}\t)/.test(line);
    if (fence || marker || indented || blank) {
      if (match.index > prose) out += inline(markdown.slice(prose, match.index), rewrite);
      out += match[0];
      prose = match.index + match[0].length;
      if (fence) {
        if (marker?.[1]?.startsWith(fence) && !marker[2]!.trim()) fence = "";
      } else if (marker) fence = marker[1]!;
      afterBlank = blank || indented;
    } else afterBlank = false;
  }
  return out + inline(markdown.slice(prose), rewrite);
}
