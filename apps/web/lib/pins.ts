import { exec } from "@/lib/db/client";
export interface Pin {
  note_id: string;
  x: number;
  y: number;
  room_id: string | null;
}
export async function listPins(): Promise<Map<string, Pin>> {
  const rows = await exec<Pin>("SELECT note_id, x, y, room_id FROM space_nodes");
  return new Map(rows.map((row) => [row.note_id, row]));
}
export async function setPin(noteId: string, x: number, y: number): Promise<void> {
  await exec(
    `INSERT INTO space_nodes (note_id, x, y, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(note_id) DO UPDATE SET x = excluded.x, y = excluded.y, updated_at = excluded.updated_at`,
    [noteId, x, y, Date.now()],
  );
}
export async function clearPin(noteId: string): Promise<void> {
  await exec("DELETE FROM space_nodes WHERE note_id = ?", [noteId]);
}
