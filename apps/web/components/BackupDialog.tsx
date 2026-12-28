"use client";
import { hasPendingWork } from "@/lib/workguard";
import { useRef, useState } from "react";
import { Dialog } from "./ui/Dialog";
import { Button } from "./ui/Button";
import { BackupEncryptionError, validBackupPassword } from "@/lib/backupencryption";
import {
  backupIsEncrypted,
  downloadVaultBackup,
  packVaultBackup,
  readVaultBackup,
  type VaultSnapshot,
} from "@/lib/vaultbackup";
import { previewBackup, restoreVaultSnapshot, snapshotVault } from "@/lib/db/client";
import { reopenAfterRestore, useCorpus } from "@/lib/store";
import { useLang, useT } from "@/lib/i18n";
import { LOCAL } from "@/locales/local";
import { ACTIVATION } from "@/locales/activation";
import { LAYER } from "@/lib/layers";
import { recoveryDrafts } from "@/lib/draftrecovery";

type Preview = Awaited<ReturnType<typeof previewBackup>>;
export function BackupDialog({ restore = false, close }: { restore?: boolean; close: () => void }) {
  const { notes, mode } = useCorpus();
  const t = useT(LOCAL),
    a = useT(ACTIVATION),
    lang = useLang();
  const [file, setFile] = useState<File | null>(null);
  const [password, setPassword] = useState(""),
    [confirm, setConfirm] = useState("");
  const [info, setInfo] = useState<Preview | null>(null);
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const archive = useRef<VaultSnapshot | null>(null);
  const action = async () => {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError("");
    try {
      if (!restore) {
        if (!validBackupPassword(password)) return setError(t("passwordRange"));
        if (confirm !== password) return setError(t("passwordMismatch"));
        if (hasPendingWork()) return setError(t("waitEdits"));
        const data = await snapshotVault();
        await downloadVaultBackup(await packVaultBackup(data, { password }));
        close();
      } else if (!info) {
        if (!file) return setError(t("selectBackup"));
        const encrypted = await backupIsEncrypted(file);
        const data = await readVaultBackup(file, encrypted ? password : undefined);
        const summary = await previewBackup(data);
        archive.current = data;
        setPassword("");
        setInfo(summary);
      } else {
        if (notes.length || recoveryDrafts().length) return setError(t("occupied"));
        await restoreVaultSnapshot(archive.current);
        reopenAfterRestore();
      }
    } catch (e) {
      if (e instanceof BackupEncryptionError) {
        const labels = {
          passwordRequired: "needPassword",
          passwordLength: "passwordRange",
          unlockFailed: "badPassword",
          encryptedFormat: "badFormat",
          cryptoUnavailable: "backupUnavailable",
        } as const;
        return setError(t(labels[e.code]));
      }
      if (e instanceof SyntaxError) return setError(t("badFormat"));
      const message = e instanceof Error ? e.message : t("checkFile");
      if (!message) return setError(t("badBackup"));
      else if (/storage rejected/.test(message)) setError(t("storeFull"));
      else if (/64 MiB/.test(message)) setError(t("backupBig"));
      else if (/empty workspace|already contains saved settings/.test(message)) setError(t("occupied"));
      else if (
        lang === "en" &&
        /^(Unsupported |Unexpected |Attachment checksum|Backup checksum|Missing note in backup relationships)/.test(
          message,
        )
      )
        setError(message);
      else if (/unsupported|unexpected/i.test(message)) setError(t("backupUnsupported"));
      else if (/checksum/i.test(message)) setError(t("backupMismatch"));
      else if (/relationships/i.test(message)) setError(t("backupRelations"));
      else setError(t(restore ? "badBackup" : "backupCreateFail"));
    } finally {
      locked.current = false;
      setBusy(false);
    }
  };
  return (
    <Dialog
      title={restore ? a("restoreAction") : t("backup")}
      closeLabel={t("close")}
      onClose={close}
      busy={busy}
      level={LAYER.recovery}
      footer={
        <>
          <Button variant="quiet" disabled={busy} onClick={close}>
            {t("close")}
          </Button>
          <Button
            data-backup-submit
            type="submit"
            form="om-backup"
            variant="primary"
            busy={busy}
            disabled={restore && (!file || mode === "memory")}
          >
            {restore ? (info ? t("restoreHere") : t("reviewBackup")) : t("downloadBackup")}
          </Button>
        </>
      }
    >
      <form
        id="om-backup"
        className="om-form"
        onSubmit={(e) => {
          e.preventDefault();
          void action();
        }}
      >
        {restore ? (
          <>
            <p>{t("restoreDetails")}</p>
            <input
              aria-label={t("backupFile")}
              type="file"
              data-backup-file
              disabled={busy}
              onChange={(e) => {
                setFile(e.currentTarget.files?.[0] ?? null);
                archive.current = null;
                setInfo(null);
                setError("");
              }}
            />
          </>
        ) : (
          <p>{t("passwordDetails")}</p>
        )}
        {!info ? (
          <div className="grid gap-3" data-keyboard-group>
            <label>
              {t("password")}
              <input
                data-dialog-initial-focus={restore ? undefined : ""}
                type="password"
                autoComplete="off"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                data-backup-password
                placeholder={restore ? t("passwordOptional") : undefined}
                data-backup-unlock-password={restore || undefined}
                maxLength={512}
                disabled={busy}
              />
            </label>
            {!restore && (
              <label>
                {t("repeat")}
                <input
                  type="password"
                  autoComplete="off"
                  value={confirm}
                  data-backup-repeat
                  onChange={(e) => setConfirm(e.target.value)}
                  disabled={busy}
                />
              </label>
            )}
          </div>
        ) : (
          <div data-backup-preview className="rounded-corner bg-spot p-3">
            <p>
              {[
                t(info.notes === 1 ? "noteOne" : "noteCount", { n: info.notes }),
                t(info.attachments === 1 ? "fileOne" : "fileCount", { n: info.attachments }),
                t(info.links === 1 ? "linkOne" : "linkCount", { n: info.links }),
                t(info.revisions === 1 ? "versionOne" : "versionCount", { n: info.revisions }),
              ].join(" · ")}
            </p>
            {info.legacy && (
              <>
                <p className="mt-3">{t("translated", { n: info.skipped })}</p>
                {info.paused > 0 && (
                  <p className="mt-2">
                    {t(info.paused === 1 ? "pauseOne" : "pauseMany", { n: info.paused })}
                  </p>
                )}
              </>
            )}
          </div>
        )}
        {error && (
          <p role="alert" className="text-flag">
            {error}
          </p>
        )}
      </form>
    </Dialog>
  );
}
