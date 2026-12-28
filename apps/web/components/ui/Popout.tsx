"use client";
import { useEffect, useRef, type KeyboardEvent } from "react";
import { usePopupPosition } from "@/lib/usePopupPosition";
import { usePopoverDismiss } from "@/lib/usePopoverDismiss";
import { createPortal } from "react-dom";
import type { CSSProperties, ReactNode } from "react";
import { BTN, HIGHLIGHT, MENU } from "@/lib/ui";
import type { PopupAlignment, PopupTarget } from "@/lib/popupgeometry";
function moveChoice(event: KeyboardEvent<HTMLDivElement>) {
  if (!(event.target instanceof HTMLButtonElement) || event.nativeEvent.isComposing) return;
  const rows = [...event.currentTarget.querySelectorAll<HTMLButtonElement>("button:enabled")];
  const index = rows.indexOf(event.target);
  const moves: Record<string, number> = {
    ArrowDown: (index + 1) % rows.length,
    ArrowRight: (index + 1) % rows.length,
    ArrowUp: (index + rows.length - 1) % rows.length,
    ArrowLeft: (index + rows.length - 1) % rows.length,
    Home: 0,
    End: rows.length - 1,
  };
  const next = moves[event.key];
  if (next !== undefined) {
    event.preventDefault();
    rows[next]?.focus();
  }
}

export function Popout({
  anchor,
  align = "right",
  side = "bottom",
  width = "w-56",
  onClose,
  onEscape,
  children,
  hook,
  panelStyle,
  nested = false,
  suggestionFor,
  focusChoices = false,
}: {
  anchor: PopupTarget;
  align?: PopupAlignment;
  side?: "bottom" | "top";
  width?: string;
  onClose: () => void;
  onEscape?: () => void;
  children: ReactNode;
  hook?: Record<string, string>;
  panelStyle?: CSSProperties;
  nested?: boolean;
  suggestionFor?: HTMLElement | null;
  focusChoices?: boolean;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const pos = usePopupPosition(panelRef, anchor, align, side, undefined, !!suggestionFor);
  const level = usePopoverDismiss(panelRef, onEscape ?? onClose, nested, suggestionFor);
  const visible = !!pos;
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel || !visible || !focusChoices) return;
    const selected = panel.querySelector<HTMLButtonElement>('button[aria-pressed="true"]:enabled');
    (selected ?? panel.querySelector<HTMLButtonElement>("button:enabled"))?.focus({
      preventScroll: true,
    });
    selected?.scrollIntoView({ block: "nearest" });
  }, [visible, focusChoices]);
  if (typeof document === "undefined") return null;
  return createPortal(
    <>
      {!suggestionFor && (
        <div
          className={`fixed inset-0 ${nested ? "z-nested-scrim" : "z-scrim"}`}
          style={{ zIndex: level - (nested ? 5 : 10) }}
          onClick={onClose}
        />
      )}
      <div
        {...hook}
        ref={panelRef}
        data-popout
        onKeyDown={
          focusChoices
            ? (event) => {
                if (event.key === "Tab" && anchor instanceof HTMLElement) {
                  // Resume the trigger's tab order rather than tabbing from the body portal.
                  anchor.focus({ preventScroll: true });
                  onClose();
                  return;
                }
                moveChoice(event);
              }
            : undefined
        }
        className={`motion-pop fixed ${nested ? "z-nested" : "z-panel"} ${width} overflow-x-hidden overflow-y-auto overscroll-contain rounded-corner border border-line-strong bg-surface text-xs leading-4`}
        style={
          pos
            ? { ...panelStyle, left: pos.left, top: pos.top, zIndex: level }
            : {
                ...panelStyle,
                zIndex: level,
                top: 0,
                left: 0,
                visibility: "hidden",
              }
        }
      >
        {children}
      </div>
    </>,
    document.body,
  );
}

// The text field owns keyboard input and focus, including IME composition.
// Keep the same row geometry and selection feedback in all suggestion lists.
export function SuggestionList<T>({
  owner,
  anchor,
  align = "left",
  width,
  id,
  label,
  items,
  active,
  setActive,
  itemKey,
  render,
  choose,
  onClose,
  empty,
  hook,
  itemHook,
}: {
  owner: HTMLElement;
  anchor: PopupTarget;
  align?: "left" | "center";
  width: string;
  id: string;
  label?: string;
  items: readonly T[];
  active: number;
  setActive: (index: number) => void;
  itemKey: (item: T) => string;
  render: (item: T) => ReactNode;
  choose: (item: T) => void;
  onClose: () => void;
  empty?: string;
  hook?: Record<string, string>;
  itemHook?: (item: T) => Record<string, string>;
}) {
  const selected = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    selected.current?.scrollIntoView({ block: "nearest" });
  }, [active]);
  return (
    <Popout
      anchor={anchor}
      align={align}
      width={width}
      suggestionFor={owner}
      hook={hook}
      onClose={onClose}
    >
      <div id={id} role="listbox" aria-label={label} className={MENU.group}>
        {items.map((item, index) => (
          <button
            {...itemHook?.(item)}
            key={itemKey(item)}
            id={`${id}-${index}`}
            ref={index === active ? selected : undefined}
            role="option"
            aria-selected={index === active}
            tabIndex={-1}
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onMouseMove={() => setActive(index)}
            onClick={() => choose(item)}
            className={`${BTN.actionRow} ${HIGHLIGHT.row(index === active)} shrink-0 text-ink [overflow-wrap:anywhere]`}
          >
            {render(item)}
          </button>
        ))}
      </div>
      {!items.length && empty && (
        <p role="status" className="px-3 py-2 text-ink-2">
          {empty}
        </p>
      )}
    </Popout>
  );
}
