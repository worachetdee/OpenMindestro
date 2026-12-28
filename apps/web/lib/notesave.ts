export interface NotePatch {
  restorePoint?: boolean;
  title?: string;
  content_md?: string;
  word_count?: number;
  type_theme?: string | null;
}
export type SaveResult =
  | {
      ok: true;
    }
  | {
      ok: false;
      error: string;
    };
export type SaveNote = (id: string, patch: NotePatch, expected?: NotePatch) => Promise<SaveResult>;
const writes = new Map<string, Promise<SaveResult>>();
export function serializeNoteWrite(id: string, write: () => Promise<SaveResult>): Promise<SaveResult> {
  const previous = writes.get(id) ?? Promise.resolve<SaveResult>({ ok: true });
  const next = previous.then(write).catch((error): SaveResult => ({ ok: false, error: String(error) }));
  writes.set(id, next);
  void next.then(() => {
    if (writes.get(id) === next) writes.delete(id);
  });
  return next;
}
export interface PendingNoteSave {
  key: string;
  noteId: string;
  revision: number;
  patch: NotePatch;
  snapshot: NotePatch;
  expected?: NotePatch;
  updatedAt: number;
  failed: boolean;
}
export interface SaveJournal {
  put: (entry: PendingNoteSave) => boolean;
  remove: (key: string) => void;
  release?: (key: string) => void;
}
export class NoteSaveQueue {
  private pending = new Map<string, PendingNoteSave>();
  private flights = new Map<string, Promise<void>>();
  private revision = 0;
  private unpersisted = new Set<string>();
  get journalFailed() {
    return this.unpersisted.size > 0;
  }
  readonly writer: string;
  private save: SaveNote;
  private journal: SaveJournal;
  private changed: () => void;
  constructor(writer: string, save: SaveNote, journal: SaveJournal, changed: () => void) {
    this.writer = writer;
    this.save = save;
    this.journal = journal;
    this.changed = changed;
  }
  get(id: string) {
    return this.pending.get(id);
  }
  get size() {
    return this.pending.size;
  }
  queue(id: string, patch: NotePatch, baseline: NotePatch = {}) {
    const previous = this.pending.get(id);
    const entry: PendingNoteSave = {
      key: `${this.writer}:${id}`,
      noteId: id,
      revision: ++this.revision,
      patch: { ...previous?.patch, ...patch },
      snapshot: { ...baseline, ...previous?.snapshot, ...patch },
      expected: { ...baseline, ...previous?.expected },
      updatedAt: Date.now(),
      failed: false,
    };
    this.pending.set(id, entry);
    this.record(entry);
    this.changed();
    return !this.unpersisted.has(id);
  }
  flush(id: string): Promise<void> {
    const running = this.flights.get(id);
    if (running) return running;
    const flight = Promise.resolve()
      .then(async () => {
        for (;;) {
          const entry = this.pending.get(id);
          if (!entry || entry.failed) return;
          let result: SaveResult;
          try {
            result = await this.save(id, entry.patch, entry.expected);
          } catch (error) {
            result = { ok: false, error: String(error) };
          }
          const latest = this.pending.get(id);
          if (!result.ok) {
            if (latest) {
              latest.failed = true;
              this.record(latest);
            }
            this.changed();
            return;
          }
          if (latest?.revision === entry.revision) {
            this.pending.delete(id);
            this.unpersisted.delete(id);
            this.journal.remove(entry.key);
          } else if (latest) {
            latest.expected = { ...latest.expected, ...entry.patch };
            this.record(latest);
          }
          this.changed();
        }
      })
      .finally(() => {
        this.flights.delete(id);
      });
    this.flights.set(id, flight);
    return flight;
  }
  flushAll(except?: string) {
    return Promise.all(
      [...this.pending.keys()].filter((id) => id !== except).map((id) => this.flush(id)),
    );
  }
  retry(id: string) {
    const entry = this.pending.get(id);
    if (entry) entry.failed = false;
    this.changed();
    return this.flush(id);
  }
  private record(entry: PendingNoteSave) {
    if (this.journal.put(entry)) this.unpersisted.delete(entry.noteId);
    else this.unpersisted.add(entry.noteId);
  }
}
