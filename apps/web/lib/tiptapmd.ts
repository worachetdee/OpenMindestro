import type { Editor } from "@tiptap/react";
import type { ColSpec } from "@/lib/coltype";
import { encodeColLines } from "@/lib/coltype";
import { encodeTableWidths } from "@/lib/tablewidth";
export function getMd(editor: Editor): string {
  const md = editor.storage.markdown.getMarkdown() as string;
  const raw = md.replace(/\\([\[\]])/g, "$1");
  const withWidths = encodeTableWidths(raw, editor.state.doc);
  const perTable: (ColSpec[] | null)[] = [];
  editor.state.doc.descendants((node) => {
    if (node.type.name !== "table") return true;
    perTable.push((node.attrs.cols as ColSpec[] | null) ?? null);
    return false;
  });
  return encodeColLines(withWidths, perTable);
}
