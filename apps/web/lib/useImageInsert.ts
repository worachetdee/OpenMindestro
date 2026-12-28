"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import type { Transaction } from "@tiptap/pm/state";
import { ATTACHMENT_SCHEME, isImageMime, prepareImageBytes, saveAttachment } from "./attachments";
import { newId } from "./id";
import { afterOutermostTable } from "./tablecell";
import { holdWork, releaseWork } from "./workguard";
export function useImageInsert() {
  const jobs = useRef(new Set<() => void>());
  const [state, setState] = useState<"adding" | "cancelled" | null>(null);
  const cancel = useCallback(() => {
    if (!jobs.current.size) return;
    for (const retire of jobs.current) retire();
    setState("cancelled");
  }, []);
  useEffect(() => {
    const pending = jobs.current;
    return () => {
      for (const retire of pending) retire();
    };
  }, []);
  useEffect(() => {
    if (state !== "cancelled") return;
    const timer = setTimeout(() => setState(null), 4000);
    return () => clearTimeout(timer);
  }, [state]);
  const insert = useCallback((editor: Editor, files: File[], trouble: (reason: string) => void) => {
    if (editor.isDestroyed || !editor.isEditable) return;
    const { selection } = editor.state;
    const field = document.activeElement;
    const title =
      field instanceof HTMLTextAreaElement && field.hasAttribute("data-note-title")
        ? { field, value: field.value, start: field.selectionStart, end: field.selectionEnd }
        : null;
    const afterTable = afterOutermostTable(editor.state, selection.from);
    let anchor = afterTable ?? selection.from;
    let changed = false;
    let live = true;
    const token = "image:" + newId();
    function track({
      transaction,
      appendedTransactions,
    }: {
      transaction: Transaction;
      appendedTransactions: Transaction[];
    }) {
      for (const tr of [transaction, ...appendedTransactions]) {
        if (!tr.docChanged) continue;
        changed = true;
        const mapped = tr.mapping.mapResult(anchor, -1);
        if (mapped.deletedAcross) {
          retire();
          if (!jobs.current.size) setState("cancelled");
          return;
        }
        anchor = mapped.pos;
      }
    }
    function retire() {
      if (!live) return;
      live = false;
      editor.off("transaction", track);
      jobs.current.delete(retire);
      releaseWork(token);
    }
    jobs.current.add(retire);
    holdWork(token);
    setState("adding");
    editor.on("transaction", track);
    void (async () => {
      const images = [];
      for (const file of files) {
        if (!isImageMime(file.type)) continue;
        try {
          const prepared = await prepareImageBytes(file);
          if (!live || editor.isDestroyed || !editor.isEditable) return;
          const id = await saveAttachment(prepared.bytes, prepared.mime);
          if (!live) return;
          images.push({
            type: "image",
            attrs: { src: ATTACHMENT_SCHEME + id, alt: file.name.replace(/\.\w+$/, "") },
          });
        } catch (error) {
          if (!live) return;
          trouble(error instanceof Error ? error.message : String(error));
        }
      }
      if (!images.length || !live || editor.isDestroyed || !editor.isEditable) return;
      editor.off("transaction", track);
      const untouched = !changed && selection.eq(editor.state.selection);
      const target = untouched && afterTable === null ? selection : anchor;
      const active = document.activeElement;
      const sameTitle =
        title &&
        active === title.field &&
        title.value === title.field.value &&
        title.start === title.field.selectionStart &&
        title.end === title.field.selectionEnd;
      const focus =
        untouched &&
        (editor.isFocused ||
          active === document.body ||
          sameTitle ||
          !!active?.closest("[data-toolbar]"));
      const chain = editor.chain();
      if (focus) chain.focus();
      chain
        .insertContentAt(target, [...images, { type: "paragraph" }], { updateSelection: untouched })
        .run();
    })()
      .catch((error) => {
        if (live) trouble(error instanceof Error ? error.message : String(error));
      })
      .finally(() => {
        if (!live) return;
        retire();
        if (!jobs.current.size) setState(null);
      });
  }, []);
  return { insert, cancel, state };
}
