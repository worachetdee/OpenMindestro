// A browser can deny even reading window.localStorage. Keep display choices
// usable in this tab. Notes, drafts, profile data and storage selection have
// their own durability checks and must never use this fallback.
const temporary = new Map<string, string | null>();

function write(key: string, value: string | null) {
  if (typeof window === "undefined") return;
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
    temporary.delete(key);
  } catch {
    temporary.set(key, value);
  }
}

export const viewSettings = {
  getItem(key: string): string | null {
    if (typeof window === "undefined") return null;
    if (temporary.has(key)) return temporary.get(key) ?? null;
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem(key: string, value: string) {
    write(key, value);
  },
  removeItem(key: string) {
    write(key, null);
  },
};
