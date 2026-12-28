import { formatDate, readDateFormat } from "@/lib/datetime";
import { exec } from "@/lib/db/client";
import { HTML_LANG, type Lang } from "@/lib/i18n";
import { CATEGORIES, type CategoryId } from "@/locales/templates";
export const TEMPLATES_FOLDER = "Templates";
export function templateCategory(folder: string | null): string | null {
  const prefix = `${TEMPLATES_FOLDER}/`;
  if (!folder || !folder.startsWith(prefix)) return null;
  return folder.slice(prefix.length) || null;
}
export function matchCategory(sub: string | null): CategoryId | null {
  if (!sub) return null;
  const want = sub.trim().toLowerCase();
  for (const cat of CATEGORIES) {
    if (cat.id === want) return cat.id;
    for (const name of Object.values(cat.name)) {
      if (name && name.toLowerCase() === want) return cat.id;
    }
  }
  return null;
}
export function fillTemplate(body: string, lang: Lang, asFace = false): string {
  const now = new Date();
  if (!asFace) {
    const pad = (n: number) => String(n).padStart(2, "0");
    const iso = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    return body.replaceAll("{date}", iso);
  }
  const fmt = readDateFormat();
  const today =
    fmt === "auto"
      ? new Intl.DateTimeFormat(HTML_LANG[lang], {
          dateStyle: "medium",
        }).format(now)
      : formatDate(now, lang, fmt);
  return body.replaceAll("{date}", today);
}
export interface UserTemplate {
  id: string;
  name: string;
  body: string;
  task: boolean;
  goal: boolean;
  category: string | null;
}
export async function listUserTemplates(): Promise<UserTemplate[]> {
  const rows = await exec<{
    id: string;
    title: string;
    content_md: string;
    folder: string | null;
    kind: "note" | "task";
    is_goal: 0 | 1;
  }>(
    `SELECT id, title, content_md, folder, kind, is_goal FROM notes
     WHERE deleted_at IS NULL AND archived = 0
       AND (folder = ? OR folder LIKE ?)
       AND title != ''
     ORDER BY folder COLLATE NOCASE, title COLLATE NOCASE`,
    [TEMPLATES_FOLDER, `${TEMPLATES_FOLDER}/%`],
  );
  return rows.map((r) => ({
    id: r.id,
    name: r.title,
    body: r.content_md,
    task: r.kind === "task",
    goal: r.kind === "task" && r.is_goal === 1,
    category: templateCategory(r.folder),
  }));
}

export function isTemplate(folder: string | null) {
  return folder === TEMPLATES_FOLDER || !!templateCategory(folder);
}
