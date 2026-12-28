"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "@/lib/router";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/settings/Field";
import {
  discardRecovery,
  recoveryIsActive,
  waitForRecoveryRelease,
  OPEN_DRAFT_RECOVERY_EVENT,
} from "@/lib/draftrecovery";
import { useRecoveryDrafts } from "@/lib/useRecoveryDrafts";
import { insertRecoveryNote } from "@/lib/local-write";
import { useCorpus } from "@/lib/store";
import { newId } from "@/lib/id";
import { HTML_LANG, useLang, useT } from "@/lib/i18n";
import { useTwoStep } from "@/lib/useTwoStep";
import { useModalTransition } from "@/lib/useModalTransition";
import { useDialog } from "@/lib/useDialog";
import { zipStore } from "@/lib/zip";
import { RECOVERY } from "@/locales/recovery";
import { LAYER } from "@/lib/layers";
const restores = new Map<string, string>();
export function RecoveryHost() {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const show = () => {
      setShown(true);
    };
    window.addEventListener(OPEN_DRAFT_RECOVERY_EVENT, show);
    return () => window.removeEventListener(OPEN_DRAFT_RECOVERY_EVENT, show);
  }, []);
  return shown ? <RecoveryCenter onClose={() => setShown(false)} /> : null;
}
export function RecoverySettings() {
  const t = useT(RECOVERY);
  const [shown, setShown] = useState(false);
  return (
    <>
      <Field label={t("title")}>
        <Button data-recovery-settings onClick={() => setShown(true)}>
          {t("review")}
        </Button>
      </Field>
      {shown && <RecoveryCenter onClose={() => setShown(false)} />}
    </>
  );
}
export function RecoveryCenter({ onClose }: { onClose: () => void }) {
  const t = useT(RECOVERY);
  const lang = useLang();
  const router = useRouter();
  const { mode, refresh, open } = useCorpus();
  const drafts = useRecoveryDrafts();
  const [selected, setSelected] = useState<string | null>(null);
  const entry = drafts.find((draft) => draft.key === selected) ?? drafts[0];
  const identity = entry
    ? JSON.stringify([entry.key, entry.revision, entry.updatedAt, entry.snapshot])
    : "";
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [error, setError] = useState<"failed" | "restoreFailed" | "discardFailed" | null>(null);
  const [done, setDone] = useState<{
    identity: string;
    id: string;
  } | null>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const { active, requestClose } = useModalTransition(onClose);
  const writable = mode === "opfs" || mode === "idb";
  const restored = done?.identity === identity ? done : null;
  const key = entry?.key;
  const editing = !!key && recoveryIsActive(key);
  const [released, setReleased] = useState<string>();
  useEffect(() => {
    setSelected(key ?? null);
    setReleased(undefined);
    if (!key || editing) return;
    const controller = new AbortController();
    void waitForRecoveryRelease(key, controller.signal)
      .then(() => {
        if (!controller.signal.aborted) setReleased(key);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError("discardFailed");
      });
    return () => controller.abort();
  }, [key, editing]);
  const protectedDraft = editing || released !== key;
  const discard = useTwoStep(async () => {
    if (!entry || protectedDraft || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      setError((await discardRecovery(entry)) ? null : "discardFailed");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  });
  const disarm = discard.disarm;
  useEffect(() => {
    disarm();
    setError(null);
  }, [identity, disarm]);
  useDialog(
    dialog,
    () => {
      if (!busyRef.current) requestClose();
    },
    { level: LAYER.recovery, dismissible: !busy },
  );
  const download = () => {
    try {
      const encoder = new TextEncoder();
      const files = drafts.map((draft, index) => ({
        name: `recovery-${index + 1}.md`,
        modifiedAt: draft.updatedAt,
        data: encoder.encode(`# ${draft.snapshot.title ?? ""}\n\n${draft.snapshot.content_md ?? ""}`),
      }));
      files.push({
        name: "recovery.json",
        modifiedAt: Date.now(),
        data: encoder.encode(JSON.stringify({ version: 1, drafts }, null, 2)),
      });
      const url = URL.createObjectURL(zipStore(files));
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "om-recovery.zip";
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      setError(null);
    } catch {
      setError("failed");
    }
  };
  const restore = async () => {
    if (!entry || busyRef.current || !writable) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    disarm();
    const id = restores.get(identity) ?? newId();
    restores.set(identity, id);
    try {
      await insertRecoveryNote(id, entry.snapshot);
      await refresh();
      setDone({ identity, id });
    } catch {
      setError("restoreFailed");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };
  return createPortal(
    <div
      className={`scrim fixed inset-0 z-recovery flex items-center justify-center p-4 transition-opacity duration-200 motion-reduce:transition-none ${active ? "opacity-100" : "opacity-0"}`}
      onClick={(event) => {
        if (event.target === event.currentTarget && !busyRef.current) requestClose();
      }}
    >
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-label={t("title")}
        tabIndex={-1}
        data-recovery-center
        className={`flex max-h-[min(720px,calc(100dvh-2rem))] w-full max-w-3xl flex-col overflow-hidden rounded-corner border border-line-strong bg-surface text-ink outline-none transition-transform duration-200 motion-reduce:transition-none ${active ? "translate-y-0 scale-100" : "translate-y-2 scale-[0.98]"}`}
      >
        <header className="flex shrink-0 items-center gap-3 border-b border-line px-4 py-2.5">
          <h2 className="min-w-0 flex-1 font-display text-sm font-bold">{t("title")}</h2>
          <Button
            size="small"
            variant="quiet"
            icon="close"
            iconOnly
            aria-label={t("close")}
            disabled={busy}
            onClick={requestClose}
          />
        </header>
        <p className="shrink-0 px-4 py-3 text-xs leading-relaxed text-ink-2">{t("description")}</p>
        {!drafts.length ? (
          <p className="px-4 py-10 text-center text-sm text-ink-2">{t("empty")}</p>
        ) : (
          <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto border-y border-line sm:grid-cols-[210px_minmax(0,1fr)] sm:overflow-hidden">
            <nav
              aria-label={t("title")}
              className="max-h-40 overflow-y-auto border-b border-line p-2 sm:max-h-none sm:border-r sm:border-b-0"
            >
              {drafts.map((draft) => (
                <button
                  key={draft.key}
                  type="button"
                  disabled={busy}
                  aria-current={entry?.key === draft.key ? "true" : undefined}
                  data-recovery-entry={draft.key}
                  onClick={() => setSelected(draft.key)}
                  className={`mb-1 block w-full rounded-corner-sm px-3 py-2 text-left text-xs leading-relaxed transition-colors hover:bg-spot focus-visible:outline-2 focus-visible:outline-ink ${entry?.key === draft.key ? "bg-spot text-ink" : "text-ink-2"}`}
                >
                  <span className="block truncate font-medium">
                    {draft.snapshot.title || t("untitled")}
                  </span>
                  <time
                    className="mt-1 block text-ink-2"
                    dateTime={new Date(draft.updatedAt).toISOString()}
                  >
                    {new Intl.DateTimeFormat(HTML_LANG[lang], {
                      dateStyle: "medium",
                      timeStyle: "short",
                    }).format(draft.updatedAt)}
                  </time>
                </button>
              ))}
            </nav>
            {entry && (
              <section className="min-w-0 p-4 sm:overflow-y-auto" aria-label={t("preview")}>
                <p className="text-xs text-ink-2">{t(entry.noteId ? "existing" : "newDraft")}</p>
                <h3 className="mt-2 break-words font-display text-lg font-bold leading-snug">
                  {entry.snapshot.title || t("untitled")}
                </h3>
                <pre
                  data-recovery-preview
                  className="mt-4 whitespace-pre-wrap break-words font-sans text-sm leading-relaxed [overflow-wrap:anywhere]"
                >
                  {entry.snapshot.content_md ?? ""}
                </pre>
              </section>
            )}
          </div>
        )}
        <footer className="flex shrink-0 flex-col gap-3 p-4">
          <div aria-live="polite" className="text-xs leading-relaxed text-ink-2">
            {error ? (
              <p className="text-flag">{t(error)}</p>
            ) : restored ? (
              <p>{t("restored")}</p>
            ) : entry && protectedDraft ? (
              <p>{t("active")}</p>
            ) : null}
            {!writable && <p>{t("readonly")}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="quiet"
              disabled={!drafts.length || busy}
              data-recovery-download
              onClick={download}
            >
              {t("download")}
            </Button>
            <div className="flex flex-1 flex-wrap justify-end gap-2">
              <Button
                variant="danger"
                disabled={!entry || protectedDraft || busy}
                data-recovery-discard
                onClick={discard.fire}
              >
                {t(discard.armed ? "confirmDiscard" : "discard")}
              </Button>
              {restored ? (
                <Button
                  variant="primary"
                  data-recovery-open
                  onClick={() => {
                    open(restored.id);
                    router.push("/write");
                    requestClose();
                  }}
                >
                  {t("open")}
                </Button>
              ) : (
                <Button
                  variant="primary"
                  busy={busy}
                  disabled={!entry || !writable}
                  data-recovery-restore
                  onClick={() => void restore()}
                >
                  {t("restore")}
                </Button>
              )}
            </div>
          </div>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
