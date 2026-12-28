import { exec } from "@/lib/db/client";
export async function getMeta(key: string): Promise<string | null> {
  const rows = await exec<{
    value: string;
  }>("SELECT value FROM _meta WHERE key = ?", [key]);
  return rows[0]?.value ?? null;
}
export async function setMeta(key: string, value: string): Promise<void> {
  await exec(
    "INSERT INTO _meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    [key, value],
  );
}
