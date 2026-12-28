"use client";
import { SuggestionList } from "@/components/ui/Popout";
import { useId, useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import type { Editor } from "@tiptap/react";
import { normTitle, type CorpusNote } from "@/lib/corpus";
import { useT } from "@/lib/i18n";
import { WikiLink, sameSuggest, type WikiSuggestState } from "@/lib/wikilink";
import { EDITOR } from "@/locales/editor";
export interface SuggestRow {
  id: string;
  label: string;
  create: boolean;
}
export function useWikiSuggest({
  notes,
  noteId,
  editorRef,
  onOpenTarget,
}: {
  notes: CorpusNote[];
  noteId: string | undefined;
  editorRef: {
    current: Editor | null;
  };
  onOpenTarget: (target: string) => void;
}) {
  const te = useT(EDITOR);
  const listId = useId();
  const [suggest, setSuggest] = useState<WikiSuggestState | null>(null);
  const [suggestIndex, setSuggestIndex] = useState(0);
  const suggestRef = useRef<WikiSuggestState | null>(null);
  const lastQueryRef = useRef<string | undefined>(undefined);
  const rowsRef = useRef<SuggestRow[]>([]);
  const indexRef = useRef(0);
  const applyRef = useRef<(row: SuggestRow) => void>(() => {});
  const openTargetRef = useRef(onOpenTarget);
  openTargetRef.current = onOpenTarget;
  const suggestRows = useMemo<SuggestRow[]>(() => {
    if (!suggest) return [];
    const q = normTitle(suggest.query);
    const matches = notes
      .filter((n) => n.id !== noteId && n.title && (q === "" || normTitle(n.title).includes(q)))
      .slice(0, 6)
      .map((n) => ({ id: n.id, label: n.title, create: false }));
    const exact = matches.some((m) => normTitle(m.label) === q);
    if (q && !exact && !suggest.closed) {
      matches.push({ id: "create", label: suggest.query.trim(), create: true });
    }
    return matches;
  }, [suggest, notes, noteId]);
  rowsRef.current = suggestRows;
  indexRef.current = suggestIndex;
  const applySuggestion = useCallback(
    (row: SuggestRow) => {
      const state = suggestRef.current;
      const editor = editorRef.current;
      if (!state || !editor) return;
      editor
        .chain()
        .focus()
        .insertContentAt({ from: state.from, to: state.to }, `[[${row.label}]]`)
        .run();
      suggestRef.current = null;
      setSuggest(null);
    },
    [editorRef],
  );
  applyRef.current = applySuggestion;
  const wikiExtension = useMemo(
    () =>
      WikiLink.configure({
        onClickTarget: (target) => openTargetRef.current(target),
        onSuggest: (state) => {
          suggestRef.current = state;
          setSuggest((prev) => (sameSuggest(prev, state) ? prev : state));
          if (state?.query !== lastQueryRef.current) {
            lastQueryRef.current = state?.query;
            setSuggestIndex(0);
          }
        },
      }),
    [],
  );
  const dismiss = useCallback(() => {
    suggestRef.current = null;
    setSuggest(null);
  }, []);
  const handleSuggestKey = useCallback(
    (event: KeyboardEvent): boolean => {
      if (!suggestRef.current) return false;
      const rows = rowsRef.current;
      if (event.key === "Escape") {
        dismiss();
        return true;
      }
      if (rows.length === 0) return false;
      if (event.key === "ArrowDown") {
        setSuggestIndex((i) => (i + 1) % rows.length);
        return true;
      }
      if (event.key === "ArrowUp") {
        setSuggestIndex((i) => (i - 1 + rows.length) % rows.length);
        return true;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        const row = rows[indexRef.current];
        if (row) applyRef.current(row);
        return true;
      }
      return false;
    },
    [dismiss],
  );
  const suggestOpen = useCallback(() => Boolean(suggestRef.current), []);
  const editor = editorRef.current;
  const dropdown: ReactNode =
    suggest && suggestRows.length > 0 && editor && !editor.isDestroyed ? (
      <SuggestionList
        owner={editor.view.dom}
        anchor={{
          left: suggest.left,
          right: suggest.left,
          top: suggest.lineTop,
          bottom: suggest.top,
        }}
        width="w-56 wikisuggest"
        id={listId}
        label={te("typeNote")}
        items={suggestRows}
        active={suggestIndex}
        setActive={setSuggestIndex}
        choose={applySuggestion}
        onClose={dismiss}
        itemKey={(row) => `${row.id}-${row.create}`}
        render={(row) =>
          row.create ? (
            <span>
              {te("createVerb")} <span className="font-medium">{row.label}</span>
            </span>
          ) : (
            row.label
          )
        }
      />
    ) : null;
  return { wikiExtension, handleSuggestKey, suggestOpen, dropdown };
}
