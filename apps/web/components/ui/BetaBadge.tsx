import type { HTMLAttributes } from "react";
export function BetaBadge({
  onWash = false,
  label = "Beta",
  ...rest
}: {
  onWash?: boolean;
  label?: string;
} & Omit<HTMLAttributes<HTMLSpanElement>, "children" | "className">) {
  return (
    <span
      {...rest}
      className={`ml-1.5 rounded-corner-sm border px-1 py-px align-[2px] text-3xs uppercase tracking-wider text-ink-2 ${onWash ? "border-line-strong" : "border-line"}`}
    >
      {label}
    </span>
  );
}
