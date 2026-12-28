import { createLocalNote } from "./local-write";
import { fillTemplate } from "@/lib/templates";
import { tr, type Lang } from "@/lib/i18n";
import { GOAL_TEMPLATE, TASK_TEMPLATE } from "@/locales/templates";
export type TypedNoteKind = "task" | "goal";
export function typedTemplateBody(kind: TypedNoteKind, lang: Lang, captured = "") {
  const template = kind === "goal" ? GOAL_TEMPLATE : TASK_TEMPLATE;
  const body = fillTemplate(tr(template.body, lang), lang).trimEnd();
  return captured.trim() ? `${body}\n\n${captured.trim()}` : `${body}\n`;
}
export async function createTypedTemplateNote(kind: TypedNoteKind, lang: Lang, folder: string | null) {
  return createLocalNote("", typedTemplateBody(kind, lang), kind, folder);
}
