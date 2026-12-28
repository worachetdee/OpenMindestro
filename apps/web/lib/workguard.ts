const holders = new Set<string>();
let armed = false;
function onBeforeUnload(event: BeforeUnloadEvent): void {
  if (!holders.size) return;
  event.preventDefault();
  event.returnValue = "";
}
function stamp(): void {
  document.documentElement.dataset.workHeld = String(holders.size);
}
export function holdWork(token: string): void {
  if (!armed) {
    window.addEventListener("beforeunload", onBeforeUnload);
    armed = true;
  }
  holders.add(token);
  stamp();
}
export function releaseWork(token: string): void {
  holders.delete(token);
  stamp();
}

export function hasPendingWork() {
  return holders.size > 0;
}
