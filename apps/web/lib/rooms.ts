import { newId } from "@/lib/id";
import { exec } from "@/lib/db/client";
export interface Room {
  id: string;
  name: string;
  count: number;
}
export async function listRooms(): Promise<Room[]> {
  const rows = await exec<Room>(`SELECT r.id, r.name, COUNT(s.note_id) AS count
     FROM rooms r LEFT JOIN space_nodes s ON s.room_id = r.id
     GROUP BY r.id ORDER BY r.name`);
  return rows;
}
export async function createRoom(name: string): Promise<string> {
  const clean = name.trim();
  if (!clean) throw new Error("a room needs a name");
  const existing = await exec<{
    id: string;
  }>("SELECT id FROM rooms WHERE name = ? LIMIT 1", [clean]);
  if (existing[0]) return existing[0].id;
  const id = newId();
  await exec("INSERT INTO rooms (id, name, created_at) VALUES (?, ?, ?)", [id, clean, Date.now()]);
  return id;
}
export async function setPinRoom(noteId: string, roomId: string | null): Promise<void> {
  await exec("UPDATE space_nodes SET room_id = ?, updated_at = ? WHERE note_id = ?", [
    roomId,
    Date.now(),
    noteId,
  ]);
}
export async function sweepEmptyRooms(): Promise<void> {
  await exec(
    "DELETE FROM rooms WHERE id NOT IN (SELECT DISTINCT room_id FROM space_nodes WHERE room_id IS NOT NULL)",
  );
}
export async function roomMembers(roomId: string): Promise<Set<string>> {
  const rows = await exec<{
    note_id: string;
  }>("SELECT note_id FROM space_nodes WHERE room_id = ?", [roomId]);
  return new Set(rows.map((r) => r.note_id));
}
