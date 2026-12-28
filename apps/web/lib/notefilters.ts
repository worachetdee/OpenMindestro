export type NotesActivityFilter = "all" | "recent" | "pinned";
export const NOTE_ACTIVITY_FILTER_KEY = "om-notes-activity-filter";
export const NOTES_ACTIVITY_EVENT = "om:notes-activity";
export function isNotesActivityFilter(value: unknown): value is NotesActivityFilter {
  return value === "all" || value === "recent" || value === "pinned";
}
export function requestNotesActivity(filter: NotesActivityFilter): void {
  try {
    localStorage.setItem(NOTE_ACTIVITY_FILTER_KEY, filter);
  } catch {}
  window.dispatchEvent(
    new CustomEvent<NotesActivityFilter>(NOTES_ACTIVITY_EVENT, {
      detail: filter,
    }),
  );
}
