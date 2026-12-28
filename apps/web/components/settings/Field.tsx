import type { ReactNode } from "react";
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline gap-3">
      <span className="w-24 shrink-0 text-xs text-ink-2">{label}</span>
      <span className="flex-1 text-sm">{children}</span>
    </div>
  );
}
