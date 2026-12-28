"use client";
import { useState } from "react";
import { BackupDialog } from "../BackupDialog";
import { Button } from "../ui/Button";
import { SettingsGroup } from "./SettingsGroup";
import { RecoverySettings } from "../RecoveryCenter";
import { useCorpus } from "@/lib/store";
import { useRouter } from "@/lib/router";
import { useT } from "@/lib/i18n";
import { LOCAL } from "@/locales/local";
import { ACTIVATION } from "@/locales/activation";
import { hasPendingWork } from "@/lib/workguard";
import { downloadVault } from "@/lib/vault";
import { EV } from "@/lib/events";
import { ImportSummary } from "../ImportSummary";
import { ImportCenter } from "../ImportCenter";

export function DataSettings({ initial = "" }: { initial?: string }) {
  const { refresh, open, setLastImport, mode, persistence, recheckPersistence } = useCorpus();
  const [show, setShow] = useState(initial);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const l = useT(LOCAL),
    a = useT(ACTIVATION);
  const router = useRouter();
  const close = () => setShow("");
  const markdown = async () => {
    setBusy(true);
    setError("");
    try {
      if (hasPendingWork()) throw Error(l("waitEdits"));
      await downloadVault();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <SettingsGroup title={l("storage")}>
        <p className="text-sm">{l("where")}</p>
        <p data-storage-kind className="text-xs text-ink-2">
          {mode === "opfs"
            ? "SQLite · OPFS"
            : mode === "idb"
              ? "SQLite · IndexedDB"
              : mode === "readonly"
                ? l("readonly")
                : l("temporaryName")}{" "}
          ·{" "}
          {persistence === "persisted"
            ? l("granted")
            : persistence === "best-effort"
              ? l("reclaim")
              : l("noPersistence")}
        </p>
        {persistence === "best-effort" && (
          <div>
            <Button size="small" variant="secondary" onClick={recheckPersistence}>
              {l("persist")}
            </Button>
          </div>
        )}
      </SettingsGroup>
      <SettingsGroup title={l("importExport")}>
        <p className="text-xs text-ink-2">{l("portable")}</p>
        <div className="flex flex-wrap gap-2">
          <Button
            icon="file"
            variant="secondary"
            data-settings-import
            onClick={() => setShow("import")}
          >
            {a("importStep")}
          </Button>
          <Button
            icon="download"
            variant="secondary"
            data-export-markdown
            busy={busy}
            onClick={() => void markdown()}
          >
            {l("export")}
          </Button>
        </div>
        <ImportSummary settings />
        {error && <p role="alert">{error}</p>}
      </SettingsGroup>
      <SettingsGroup title={l("protected")}>
        <p className="text-xs text-ink-2">{l("beforeClear")}</p>
        <div className="flex flex-wrap gap-2">
          <Button icon="lock" variant="primary" data-backup-open onClick={() => setShow("backup")}>
            {l("backup")}
          </Button>
          {mode !== "memory" && (
            <Button
              icon="history"
              variant="secondary"
              data-restore-open
              onClick={() => setShow("restore")}
            >
              {a("restoreAction")}
            </Button>
          )}
        </div>
      </SettingsGroup>
      <SettingsGroup title={l("interrupted")}>
        <p className="text-xs text-ink-2">{l("recoverText")}</p>
        <RecoverySettings />
      </SettingsGroup>
      {show === "import" && (
        <ImportCenter
          overlayLevel={140}
          onClose={close}
          onImported={async (result) => {
            setLastImport(result);
            await refresh();
            if (result.ids[0]) {
              open(result.ids[0]);
              router.replace("/write");
            }
            window.dispatchEvent(new Event(EV.layout));
          }}
        />
      )}
      {(show === "backup" || show === "restore") && (
        <BackupDialog restore={show === "restore"} close={close} />
      )}
    </>
  );
}
