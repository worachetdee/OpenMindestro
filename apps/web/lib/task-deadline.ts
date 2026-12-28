export function dueClock(at: number): number | null {
  const d = new Date(at);
  const m = d.getHours() * 60 + d.getMinutes();
  return m === 720 || m === 0 ? null : m;
}
export function taskDeadline(at: number): number {
  if (dueClock(at) !== null) return at;
  const d = new Date(at);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime() - 1;
}
export function isTaskLate(at: number | null, now: number): boolean {
  return at !== null && at < now && taskDeadline(at) < now;
}
