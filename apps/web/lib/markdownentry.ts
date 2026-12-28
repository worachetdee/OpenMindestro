import type { Editor } from "@tiptap/core";
const EMPTY_TASK_SENTINEL = "\u2063";
export function prepareMarkdownTasks(markdown: string): string {
  return markdown.replace(
    /^([ \t]*[-+*][ \t]+\[[ xX]\])[^\S\r\n\u2028\u2029]*$/gm,
    `$1 ${EMPTY_TASK_SENTINEL}`,
  );
}
export function removeEmptyTaskSentinels(editor: Editor, emitUpdate: boolean): void {
  const points: number[] = [];
  editor.state.doc.descendants((node, position) => {
    if (!node.isText || !node.text?.includes(EMPTY_TASK_SENTINEL)) return;
    for (let index = 0; index < node.text.length; index += 1) {
      if (node.text[index] === EMPTY_TASK_SENTINEL) {
        points.push(position + index);
      }
    }
  });
  if (!points.length) return;
  const transaction = editor.state.tr;
  for (const position of points.reverse()) {
    transaction.delete(position, position + 1);
  }
  transaction.setMeta("preventUpdate", !emitUpdate);
  editor.view.dispatch(transaction);
  for (const checkbox of editor.view.dom.querySelectorAll<HTMLInputElement>(
    'input[type="checkbox"][aria-label]',
  )) {
    const label = checkbox.getAttribute("aria-label") ?? "";
    if (label.includes(EMPTY_TASK_SENTINEL)) {
      checkbox.setAttribute("aria-label", label.replaceAll(EMPTY_TASK_SENTINEL, "empty task item"));
    }
  }
}
export function setMarkdownContent(editor: Editor, markdown: string, emitUpdate: boolean): void {
  editor.commands.setContent(prepareMarkdownTasks(markdown), { emitUpdate });
  removeEmptyTaskSentinels(editor, emitUpdate);
}
