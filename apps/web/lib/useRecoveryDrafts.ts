"use client";
import { useEffect, useState } from "react";
import { DRAFT_RECOVERY_EVENT, recoveryDrafts } from "@/lib/draftrecovery";
import type { PendingNoteSave } from "@/lib/notesave";
export function useRecoveryDrafts() {
  const [drafts, setDrafts] = useState<PendingNoteSave[]>([]);
  useEffect(() => {
    const read = () => setDrafts(recoveryDrafts());
    read();
    const timer = setInterval(read, 5000);
    window.addEventListener(DRAFT_RECOVERY_EVENT, read);
    window.addEventListener("storage", read);
    return () => {
      clearInterval(timer);
      window.removeEventListener(DRAFT_RECOVERY_EVENT, read);
      window.removeEventListener("storage", read);
    };
  }, []);
  return drafts;
}
