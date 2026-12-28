import { lexicalTokens } from "../lexical";
const generic = new Set(
  "note notes record records log logs 記録 ノート こと もの ため ます ました です บันทึก โน้ต การ ใน และ ของ ที่ ได้ กับ เป็น ให้ มี 记录 紀錄 記錄 筆記 笔记".split(
    " ",
  ),
);
export function sparkTerms(markdown: string): Set<string> {
  const text = [...new Set(markdown.split(/\n+/))].join("\n");
  return new Set(lexicalTokens(text).filter((term) => term.length > 1 && !generic.has(term)));
}
