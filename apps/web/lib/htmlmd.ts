"use client";
import { Editor } from "@tiptap/core";
import Link from "@tiptap/extension-link";
import Image from "@tiptap/extension-image";
import { Table } from "@tiptap/extension-table";
import { TableMarkdown } from "@/lib/tablemd";
import TableCell from "@tiptap/extension-table-cell";
import TableHeader from "@tiptap/extension-table-header";
import TableRow from "@tiptap/extension-table-row";
import TaskItem from "@tiptap/extension-task-item";
import TaskList from "@tiptap/extension-task-list";
import { DOMParser as ProseMirrorParser } from "@tiptap/pm/model";
import { NoteStarterKit as StarterKit } from "@/lib/notestarter";
import { Markdown } from "tiptap-markdown";
let shared: Editor | null = null;
let legacy: Editor | null = null;
function makeConverter(tables: "gfm" | "legacy"): Editor {
  return new Editor({
    element: document.createElement("div"),
    extensions: [
      StarterKit,
      Image.extend({ addNodeView: () => () => ({ dom: document.createElement("span") }) }),
      TaskList,
      TaskItem.configure({ nested: true }),
      tables === "gfm"
        ? TableMarkdown.configure({ resizable: false })
        : Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      Link.configure({ openOnClick: false }),
      Markdown.configure({ html: false, linkify: true }),
    ],
    content: "",
  });
}
function converter(): Editor {
  shared ??= makeConverter("gfm");
  return shared;
}
function legacyConverter(): Editor {
  legacy ??= makeConverter("legacy");
  return legacy;
}
export function disposeConverter(): void {
  shared?.destroy();
  shared = null;
  legacy?.destroy();
  legacy = null;
}
export interface HtmlNote {
  title: string | null;
  markdown: string;
  legacy?: {
    markdown: string;
    repair: boolean;
  }[];
  created: number | null;
  updated: number | null;
}
const CREATED_META = ["created", "created_at", "creation-date", "date"];
const UPDATED_META = ["updated", "updated_at", "modified", "last-modified"];
function metaDate(doc: Document, names: string[]): number | null {
  for (const name of names) {
    const el =
      doc.querySelector(`meta[name="${name}" i]`) ?? doc.querySelector(`meta[property="${name}" i]`);
    const raw = el?.getAttribute("content")?.trim();
    if (!raw) continue;
    const at = Date.parse(raw);
    if (Number.isFinite(at)) return at;
  }
  return null;
}
export function htmlToNote(html: string): HtmlNote {
  const template = document.createElement("template");
  template.innerHTML = html;
  const doc = document.implementation.createHTMLDocument();
  doc.body.append(template.content);
  doc
    .querySelectorAll("iframe,script,object,embed,style,link,video,audio,source,base,svg,math")
    .forEach((node) => node.remove());
  for (const el of doc.querySelectorAll("script, style, noscript, link")) {
    el.remove();
  }
  let title = doc.body.querySelector("title")?.textContent?.trim() || null;
  doc.body.querySelectorAll("title").forEach((node) => node.remove());
  const heading = doc.body.querySelector("h1");
  const headingText = heading?.textContent?.trim() || null;
  if (!title) title = headingText;
  if (heading && headingText && headingText === title) heading.remove();
  const serialize = (editor: Editor, body: HTMLElement, stable = false) => {
    const parsed = ProseMirrorParser.fromSchema(editor.schema).parse(body);
    const tr = editor.state.tr;
    if (stable) tr.setMeta("preventClearDocument", true);
    editor.view.dispatch(
      parsed.content.size > 0
        ? tr.replaceWith(0, editor.state.doc.content.size, parsed.content)
        : tr.delete(0, editor.state.doc.content.size),
    );
    return (editor.storage.markdown.getMarkdown() as string).replace(/\\([\[\]])/g, "$1").trim();
  };
  const withoutImages = (body: HTMLElement) => {
    const bare = body.cloneNode(true) as HTMLElement;
    bare.querySelectorAll("img").forEach((image) => image.remove());
    return bare;
  };
  const hadTable = Boolean(doc.body.querySelector("table"));
  const hadImage = Boolean(doc.body.querySelector("img"));
  const before = serialize(legacyConverter(), doc.body);
  const beforeNoImages = hadImage ? serialize(legacyConverter(), withoutImages(doc.body)) : null;
  const damaged = hadTable && serialize(converter(), doc.body, true) !== before;
  liftCaptions(doc.body);
  unwrapLayoutTables(doc.body);
  const markdown = serialize(converter(), doc.body, true);
  const legacyOutputs: {
    markdown: string;
    repair: boolean;
  }[] = [];
  for (const earlier of [before, beforeNoImages]) {
    if (earlier === null || earlier === markdown) continue;
    if (legacyOutputs.some((entry) => entry.markdown === earlier)) continue;
    legacyOutputs.push({ markdown: earlier, repair: damaged });
  }
  return {
    title,
    markdown,
    ...(legacyOutputs.length ? { legacy: legacyOutputs } : {}),
    created: metaDate(doc, CREATED_META),
    updated: metaDate(doc, UPDATED_META),
  };
}
function liftCaptions(body: HTMLElement): void {
  for (const caption of [...body.querySelectorAll("table > caption")]) {
    const table = caption.parentElement!;
    const line = body.ownerDocument.createElement("p");
    line.append(...Array.from(caption.childNodes));
    table.before(line);
    caption.remove();
  }
}
function unwrapLayoutTables(body: HTMLElement): void {
  const tables = [...body.querySelectorAll("table")].reverse();
  for (const table of tables) {
    const rows = table.rows;
    if (rows.length !== 1) continue;
    const cells = rows[0]!.cells;
    if (cells.length !== 1) continue;
    const cell = cells[0]!;
    table.replaceWith(...Array.from(cell.childNodes));
  }
}
