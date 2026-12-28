"use client";
import { Popout } from "@/components/ui/Popout";
import type { SortDir } from "@/lib/sort";
import { BTN, MENU } from "@/lib/ui";
export function SortPopout<T extends string>({
  anchor,
  label,
  value,
  direction,
  options,
  directions,
  onPickKey,
  onPickDirection,
  onClose,
  hook,
}: {
  anchor:
    | DOMRect
    | {
        left: number;
        right: number;
        top: number;
        bottom: number;
      };
  label: string;
  value: T;
  direction: SortDir;
  options: readonly {
    key: T;
    label: string;
  }[];
  directions: readonly {
    dir: SortDir;
    label: string;
  }[];
  onPickKey: (key: T) => void;
  onPickDirection: (dir: SortDir) => void;
  onClose: () => void;
  hook?: Record<string, string>;
}) {
  return (
    <Popout anchor={anchor} align="left" side="bottom" width="w-48" onClose={onClose} hook={hook}>
      <div className={MENU.group}>
        <p className="px-2 pb-1 pt-1 text-3xs uppercase tracking-wide text-ink-2">{label}</p>
        {options.map((option) => {
          const on = value === option.key;
          return (
            <button
              key={option.key}
              type="button"
              data-sort-key={option.key}
              aria-pressed={on}
              onClick={() => onPickKey(option.key)}
              className={`${BTN.actionRow} flex items-center gap-2 text-xs ${on ? "bg-spot text-ink" : "text-ink-2 hover:text-ink"}`}
            >
              <span className="min-w-0 flex-1 truncate text-left">{option.label}</span>
            </button>
          );
        })}
      </div>
      <div data-sort-separator className={MENU.panelSeparator} />
      <div className={MENU.group}>
        {directions.map((choice) => {
          const on = direction === choice.dir;
          return (
            <button
              key={choice.dir}
              type="button"
              data-sort-direction={choice.dir}
              aria-pressed={on}
              onClick={() => {
                onPickDirection(choice.dir);
                onClose();
              }}
              className={`${BTN.actionRow} flex items-center gap-2 text-xs ${on ? "bg-spot text-ink" : "text-ink-2 hover:text-ink"}`}
            >
              <span className="min-w-0 flex-1 truncate text-left">{choice.label}</span>
            </button>
          );
        })}
      </div>
    </Popout>
  );
}
