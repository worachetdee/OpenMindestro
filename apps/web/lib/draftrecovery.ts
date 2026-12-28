import type { PendingNoteSave, SaveJournal } from "@/lib/notesave";
export const DRAFT_RECOVERY_PREFIX = "om-recovery-v1:";
export const DRAFT_RECOVERY_EVENT = "om:draft-recovery";
export const OPEN_DRAFT_RECOVERY_EVENT = "om:open-draft-recovery";
export function requestDraftRecovery() {
  window.dispatchEvent(new Event(OPEN_DRAFT_RECOVERY_EVENT));
}
const active = new Set<string>();
const unlock = new Map<string, () => void>();
const lockName = (key: string) => DRAFT_RECOVERY_PREFIX + key;
function recoveryLocks() {
  try {
    return typeof navigator === "undefined" ? undefined : navigator.locks;
  } catch {
    return undefined;
  }
}
function setActive(key: string, enabled: boolean) {
  if (!enabled) {
    active.delete(key);
    unlock.get(key)?.();
    unlock.delete(key);
    return;
  }
  active.add(key);
  const locks = recoveryLocks();
  if (!locks || unlock.has(key)) return;
  const held = new Promise<void>((release) => unlock.set(key, release));
  void locks.request(lockName(key), () => held).catch(() => unlock.delete(key));
}
const retired = new Set<string>();
const memory = new Map<string, PendingNoteSave>();
function notify() {
  window.dispatchEvent(new Event(DRAFT_RECOVERY_EVENT));
}
export const draftJournal: SaveJournal = {
  release(key) {
    setActive(key, false);
    retired.add(key.split(":")[0] ?? key);
    notify();
  },
  put(entry) {
    if (!retired.has(entry.key.split(":")[0] ?? entry.key)) setActive(entry.key, true);
    memory.set(entry.key, entry);
    let persisted = false;
    try {
      localStorage.setItem(DRAFT_RECOVERY_PREFIX + entry.key, JSON.stringify(entry));
      persisted = true;
    } catch {}
    notify();
    return persisted;
  },
  remove(key) {
    setActive(key, false);
    memory.delete(key);
    try {
      localStorage.removeItem(DRAFT_RECOVERY_PREFIX + key);
    } catch {}
    notify();
  },
};
export function setRecoveryWriterActive(writer: string, enabled: boolean) {
  if (enabled) retired.delete(writer);
  else retired.add(writer);
  for (const key of memory.keys()) {
    if (!key.startsWith(writer + ":")) continue;
    setActive(key, enabled);
  }
  notify();
}
export function recoveryIsActive(key: string) {
  return active.has(key);
}
export async function waitForRecoveryRelease(key: string, signal: AbortSignal) {
  await recoveryLocks()?.request(lockName(key), { mode: "shared", signal }, () => {});
}
export async function discardRecovery(entry: PendingNoteSave): Promise<boolean> {
  const locks = recoveryLocks();
  if (active.has(entry.key)) return false;
  if (!locks) return removeSnapshot(entry);
  try {
    return await locks.request(
      lockName(entry.key),
      { ifAvailable: true },
      (lock) => Boolean(lock) && removeSnapshot(entry),
    );
  } catch {
    return false;
  }
}
function removeSnapshot(entry: PendingNoteSave): boolean {
  if (active.has(entry.key)) return false;
  const current = recoveryDrafts().find((draft) => draft.key === entry.key);
  if (!current || JSON.stringify(current) !== JSON.stringify(entry)) return false;
  try {
    const key = DRAFT_RECOVERY_PREFIX + entry.key;
    const disk = localStorage.getItem(key);
    if (disk) {
      const stored = JSON.parse(disk) as PendingNoteSave;
      if (stored.revision > entry.revision || stored.updatedAt > entry.updatedAt) return false;
    }
    localStorage.removeItem(key);
  } catch {
    return false;
  }
  memory.delete(entry.key);
  notify();
  return true;
}
export function hasNoteDraft(ids: ReadonlySet<string>): boolean {
  if (!ids.size) return false;
  for (const entry of memory.values()) if (ids.has(entry.noteId)) return true;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(DRAFT_RECOVERY_PREFIX)) continue;
      const separator = key.indexOf(":", DRAFT_RECOVERY_PREFIX.length);
      if (separator !== -1 && ids.has(key.slice(separator + 1))) return true;
    }
  } catch {}
  return false;
}
export function recoveryDrafts(): PendingNoteSave[] {
  const entries = new Map<string, PendingNoteSave>();
  try {
    for (let index = 0; index < localStorage.length; index++) {
      const key = localStorage.key(index);
      if (!key?.startsWith(DRAFT_RECOVERY_PREFIX)) continue;
      try {
        const value = JSON.parse(localStorage.getItem(key) ?? "null") as PendingNoteSave;
        if (
          value &&
          typeof value.key === "string" &&
          key === DRAFT_RECOVERY_PREFIX + value.key &&
          typeof value.noteId === "string" &&
          Number.isSafeInteger(value.revision) &&
          value.revision >= 0 &&
          typeof value.failed === "boolean" &&
          Number.isFinite(value.updatedAt) &&
          Math.abs(value.updatedAt) <= 8.64e15 &&
          validPatch(value.snapshot) &&
          validPatch(value.patch)
        )
          entries.set(value.key, value);
      } catch {}
    }
  } catch {}
  for (const [key, entry] of memory) entries.set(key, entry);
  return [...entries.values()]
    .filter(
      (entry) => entry.failed || (!active.has(entry.key) && Date.now() - entry.updatedAt >= 10000),
    )
    .sort((a, b) => b.updatedAt - a.updatedAt);
}
function validPatch(value: unknown): boolean {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const patch = value as Record<string, unknown>;
  return (
    (patch.title === undefined || typeof patch.title === "string") &&
    (patch.content_md === undefined || typeof patch.content_md === "string") &&
    (patch.type_theme === undefined ||
      patch.type_theme === null ||
      typeof patch.type_theme === "string") &&
    (patch.word_count === undefined ||
      (typeof patch.word_count === "number" &&
        Number.isFinite(patch.word_count) &&
        patch.word_count >= 0))
  );
}
