"use client";
import { useEffect, useState } from "react";
import { useCorpus } from "@/lib/store";
import { useT } from "@/lib/i18n";
import { LOCAL } from "@/locales/local";
import { EDITOR } from "@/locales/editor";
import { exec } from "@/lib/db/client";
import { getBacklinks, type CorpusNote, normTitle } from "@/lib/corpus";
import { PixelIcon } from "./PixelIcon";

type Reference = { id: string; relation: string };
export function NoteLinks({ note, onOpen }: { note: CorpusNote; onOpen?: (id: string) => void }) {
  const { notes, version, open, reportReadError } = useCorpus();
  const [links, show] = useState<Reference[]>([]);
  const t = useT(EDITOR),
    l = useT(LOCAL);
  useEffect(() => {
    let live = true;
    const load = async () => {
      const [refs, back] = await Promise.all([
        exec<Reference>(
          "SELECT source_id AS id,relation FROM source_links WHERE note_id=? UNION ALL SELECT note_id AS id,'back' AS relation FROM source_links WHERE source_id=?",
          [note.id, note.id],
        ),
        getBacklinks(note.title),
      ]);
      if (live) show([...refs, ...back.map((n) => ({ id: n.id, relation: "back" }))]);
    };
    void load().catch(reportReadError);
    return () => {
      live = false;
    };
  }, [note.id, note.title, version, reportReadError]);
  if (!links.length) return null;
  const named = new Map(notes.map((n) => [n.id, n]));
  const grouped = (back: boolean) => {
    const ids = [
      ...new Set(
        links
          .filter(
            (link) => back === (link.relation === "back") && link.id !== note.id && named.has(link.id),
          )
          .map((link) => link.id),
      ),
    ];
    return (
      ids.length > 0 && (
        <div
          data-note-links={back ? "incoming" : "sources"}
          className="flex flex-wrap items-center gap-2 border-t border-line pt-3 text-xs"
        >
          <span className="text-ink-2">{back ? t("linkedFrom") : l("sources")}</span>
          {ids.map((id) => {
            const target = named.get(id)!;
            return (
              <button
                key={id}
                data-linked-note={id}
                onClick={() => (onOpen ?? open)(id)}
                className="inline-flex max-w-full items-center gap-1.5 rounded-corner-sm border border-line bg-surface px-2 py-1.5 hover:border-ink"
              >
                <PixelIcon name="link" size={13} />
                <span className="truncate">{target.title || t("untitled")}</span>
                {normTitle(target.title) === normTitle(note.title) && target.folder && (
                  <span className="text-ink-2">{target.folder}</span>
                )}
              </button>
            );
          })}
        </div>
      )
    );
  };
  return (
    <div className="mt-8 space-y-3" data-linked-notes>
      {grouped(false)}
      {grouped(true)}
    </div>
  );
}
