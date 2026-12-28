"use client";
import { useState } from "react";
import { setSchedule } from "@/lib/corpus";
import { useT } from "@/lib/i18n";
import { useCorpus } from "@/lib/store";
import { EDITOR } from "@/locales/editor";
export function useSchedule() {
  const { refresh } = useCorpus();
  const t = useT(EDITOR);
  const [failed, setFailed] = useState<boolean | "clock">(false);
  const update = async (
    note: Parameters<typeof setSchedule>[0],
    change: Parameters<typeof setSchedule>[1] | null,
  ) => {
    if (!change) {
      setFailed("clock");
      return;
    }
    setFailed(false);
    try {
      await setSchedule(note, change);
    } catch {
      setFailed(true);
    }
    await refresh().catch(() => setFailed(true));
  };
  const warning = failed && (
    <p role="alert" data-schedule-error className="w-full text-xs text-ink">
      {t(failed === "clock" ? "invalidClock" : "checkSchedule")}
    </p>
  );
  return { update, warning, setFailed };
}
