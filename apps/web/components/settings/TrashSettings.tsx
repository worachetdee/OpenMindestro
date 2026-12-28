"use client";
import { Button } from "@/components/ui/Button";
import { StateMessage } from "@/components/ui/StateMessage";
import { listTrash, emptyTrash, purgeNote, restoreNote, type CorpusNote } from "@/lib/corpus";
import { useT } from "@/lib/i18n";
import { useCorpus } from "@/lib/store";
import { timeAgo } from "@/lib/time";
import { useTwoStep } from "@/lib/useTwoStep";
import { SETTINGS_STORAGE } from "@/locales/settings-storage";
import { useCallback, useEffect, useRef, useState } from "react";
type TrashNote = CorpusNote & {
  deleted_at?: number;
};
export function TrashSection() {
  const t = useT(SETTINGS_STORAGE);
  const { refresh } = useCorpus();
  const [trash, setTrash] = useState<TrashNote[] | null>(null);
  const [msg, setMsg] = useState("");
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const working = useRef(false);
  const load = useCallback(async () => {
    setTrash((await listTrash()) as TrashNote[]);
  }, []);
  useEffect(() => {
    void load().catch(() => setFailed(true));
  }, [load]);
  const perform = async (action: () => Promise<void>) => {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    setFailed(false);
    setMsg("");
    try {
      await action();
      await refresh();
      await load();
    } catch {
      setMsg("");
      setFailed(true);
      await load().catch(() => {});
    } finally {
      working.current = false;
      setBusy(false);
    }
  };
  const [armedRow, setArmedRow] = useState<string | null>(null);
  useEffect(() => {
    if (!armedRow) return;
    const timer = setTimeout(() => setArmedRow(null), 4000);
    return () => clearTimeout(timer);
  }, [armedRow]);
  const handleDeleteNow = async (id: string) => {
    if (working.current) return;
    purge.disarm();
    if (armedRow !== id) {
      setArmedRow(id);
      return;
    }
    setArmedRow(null);
    await perform(() => purgeNote(id));
  };
  const purge = useTwoStep(async () => {
    await perform(async () => {
      const purged = await emptyTrash();
      setMsg(
        purged === 0 ? t("purgeNothing") : t(purged === 1 ? "purgedOne" : "purgedMany", { n: purged }),
      );
    });
  });
  const handleRestore = async (id: string) => {
    purge.disarm();
    setArmedRow(null);
    await perform(() => restoreNote(id));
  };
  const handlePurge = () => {
    if (working.current) return;
    setArmedRow(null);
    setMsg("");
    purge.fire();
  };
  return (
    <div className="flex flex-col gap-3">
      <p data-attachment-retention className="text-xs text-ink-2">
        {t("attachmentRetention")}
      </p>
      {failed && (
        <StateMessage
          kind="error"
          action={
            <Button
              size="small"
              variant="secondary"
              disabled={busy}
              onClick={() => void perform(async () => {})}
            >
              {t("reloadTrash")}
            </Button>
          }
        >
          {t("trashActionFailed")}
        </StateMessage>
      )}
      {trash === null && <p className="text-xs text-ink-2">…</p>}
      {trash !== null && trash.length === 0 && <p className="text-xs text-ink-2">{t("trashEmpty")}</p>}
      {trash && trash.length > 0 && (
        <ul className="flex flex-col">
          {trash.map((note) => (
            <li
              key={note.id}
              className="flex items-baseline gap-2 border-b border-line py-1.5 last:border-b-0"
            >
              <span className={`truncate text-sm ${note.title ? "text-ink" : "text-ink-2"}`}>
                {note.title || t("untitled")}
              </span>
              <span className="shrink-0 text-2xs text-ink-2">
                {t("deletedWhen", {
                  when: timeAgo(note.deleted_at ?? note.updated_at),
                })}
              </span>
              <span className="flex-1" />
              <Button
                size="small"
                variant="secondary"
                data-restore-note={note.id}
                disabled={busy}
                onClick={() => void handleRestore(note.id)}
              >
                {t("restore")}
              </Button>
              <Button
                size="small"
                variant={armedRow === note.id ? "danger" : "quiet"}
                data-purge-note={note.id}
                disabled={busy}
                onClick={() => void handleDeleteNow(note.id)}
              >
                {armedRow === note.id ? t("deleteForever") : t("deleteNow")}
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-center gap-3 border-t border-line pt-3">
        <Button
          size="small"
          variant={purge.armed ? "danger" : "secondary"}
          data-purge-now
          disabled={busy}
          busy={busy}
          onClick={handlePurge}
        >
          {purge.armed ? t("emptyArmed") : t("emptyTrash")}
        </Button>
        {msg && <span className="text-xs text-ink-2">{msg}</span>}
      </div>
      <p className="text-xs text-ink-2">{t("trashNote")}</p>
    </div>
  );
}
