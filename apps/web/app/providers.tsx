"use client";
import { useEffect, type ReactNode } from "react";
import { LOCAL } from "@/locales/local";
import { I18nProvider, useT } from "@/lib/i18n";
import { CompactProvider } from "@/lib/compact";
import { CorpusProvider, useCorpus } from "@/lib/store";
import { TaskBoardProvider } from "@/lib/useTaskBoard";
import { offlineWorker } from "@/lib/offline/status";
import { watchKeyboard } from "@/lib/keyboard";
import { AmbientBackground } from "@/components/AmbientBackground";
import { RecoveryHost } from "@/components/RecoveryCenter";
import { DraftRecoveryBanner } from "@/components/DraftRecoveryBanner";
import { Button } from "@/components/ui/Button";

function StorageStatus() {
  const { mode, dbError, dbErrorKind, clearError, ready, setup } = useCorpus();
  const t = useT(LOCAL);
  return (
    <>
      {mode === "memory" && !setup && (
        <p data-temporary-storage role="alert" className="bg-flag p-2 text-sm text-bg">
          {t("temporary")}
        </p>
      )}
      {dbError && (
        <div
          data-storage-error={dbErrorKind}
          role="alert"
          className="flex items-center justify-center gap-3 border-b border-line bg-surface p-2 text-sm"
        >
          {dbErrorKind === "open"
            ? t("storeOpenIssue")
            : dbError.includes("Another edit reached")
              ? t("storeConflict")
              : dbError.includes("storage rejected")
                ? t("storeFull")
                : dbError}
          <Button onClick={() => location.reload()}>{t("reopen")}</Button>
          {ready && <Button onClick={clearError}>{t("dismiss")}</Button>}
        </div>
      )}
      <DraftRecoveryBanner />
      <RecoveryHost />
    </>
  );
}
export default function Providers({ children }: { children: ReactNode }) {
  useEffect(() => watchKeyboard(), []);
  useEffect(() => {
    void offlineWorker()
      ?.register("/sw.js", { updateViaCache: "none" })
      .catch(() => {});
  }, []);
  return (
    <I18nProvider>
      <CompactProvider>
        <CorpusProvider>
          <TaskBoardProvider>
            <div data-app-shell>
              <AmbientBackground />
              <StorageStatus />
              {children}
            </div>
          </TaskBoardProvider>
        </CorpusProvider>
      </CompactProvider>
    </I18nProvider>
  );
}
