import type { ReactNode } from "react";
export function StateMessage({
  children,
  kind = "empty",
  action,
  className = "",
}: {
  children: ReactNode;
  kind?: "empty" | "loading" | "error" | "success";
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      data-state-message={kind}
      role={kind === "error" ? "alert" : kind === "empty" ? undefined : "status"}
      className={`text-xs leading-relaxed ${kind === "error" ? "text-flag" : "text-ink-2"} ${className}`}
    >
      <div>{children}</div>
      {action && <div className="mt-2 flex flex-wrap gap-2">{action}</div>}
    </div>
  );
}
