import type { HTMLAttributes } from "react";
import { TAB_CONTROL } from "@/lib/ui";
export function TabControlGroup({ className = "", ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div data-tab-control-group {...props} className={`${TAB_CONTROL.group} ${className}`.trim()} />
  );
}
