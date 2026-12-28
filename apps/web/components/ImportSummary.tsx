"use client";
import { useState } from "react";
import { useCorpus } from "@/lib/store";
import { useT } from "@/lib/i18n";
import type { ImportResult } from "@/lib/vault";
import { saveToDevice } from "@/lib/device-file";
import { IMPORT_INTEGRITY } from "@/locales/import-integrity";
import { LOCAL } from "@/locales/local";
import { Button } from "./ui/Button";

export function ReportButton({ result }: { result: ImportResult }) {
  const t = useT(IMPORT_INTEGRITY);
  return (
    <Button
      size="small"
      variant="secondary"
      data-import-report
      icon="download"
      onClick={() => {
        const blob = new Blob([JSON.stringify({ version: 1, ...result }, null, 2)], {
          type: "application/json",
        });
        void saveToDevice(blob, "om-import-report.json");
      }}
    >
      {t("report")}
    </Button>
  );
}

// Keep the selection report in this tab after the picker closes. An issue
// must be visible even when a later batch was the only one that had trouble.
export function ImportSummary({ settings = false }: { settings?: boolean }) {
  const { lastImport, setup } = useCorpus();
  const [dismissed, dismiss] = useState<ImportResult | null>(null);
  const t = useT(IMPORT_INTEGRITY),
    l = useT(LOCAL);
  if (!lastImport || setup) return null;
  const unreadable = lastImport.unreadable?.length ?? 0;
  const missing = lastImport.warnings?.length ?? 0;
  const attention = unreadable + missing > 0;
  if (!settings && (dismissed === lastImport || !attention)) return null;
  return (
    <div
      data-last-import={settings || undefined}
      data-import-summary={!settings || undefined}
      className={
        settings ? "space-y-2 border-t border-line pt-3" : "shrink-0 border-b border-line bg-surface"
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <div role="status" className="min-w-0 text-xs leading-relaxed">
          {settings && <p className="text-ink-2">{t("lastImport")}</p>}
          <span className="font-medium">{t("added", { count: lastImport.imported })}</span>
          {attention && <span className="text-flag"> · {t("issues", { unreadable, missing })}</span>}
        </div>
        <div className="flex flex-wrap gap-2">
          <ReportButton result={lastImport} />
          {!settings && (
            <Button
              size="small"
              variant="quiet"
              data-import-dismiss
              onClick={() => dismiss(lastImport)}
            >
              {l("dismiss")}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
