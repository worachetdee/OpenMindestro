"use client";
import { isComposingKey } from "@/lib/keyboard";
import {
  useEffect,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { PixelIcon } from "@/components/PixelIcon";
type Surface = "notes" | "tasks";
function keyboardIsOwned(): boolean {
  const active = document.activeElement;
  if (
    active instanceof HTMLElement &&
    (active.tagName === "INPUT" ||
      active.tagName === "TEXTAREA" ||
      active.tagName === "SELECT" ||
      active.isContentEditable)
  )
    return true;
  return Boolean(
    document.querySelector(
      "[data-search-overlay],[data-bell-panel],[data-onboarding],[data-settings-close],[data-context-menu],[data-conduct-panel],[data-notes-filter-panel],[data-notes-sort-panel],[data-notes-tab-new-menu],[data-tasks-scope-panel],[data-tasks-filter-panel],[data-tasks-sort-panel],[data-tasks-new-menu]",
    ),
  );
}
export function TabSearchControl({
  surface,
  value,
  label,
  clearLabel,
  enabled = true,
  onChange,
  onOpen,
}: {
  surface: Surface;
  value: string;
  label: string;
  clearLabel: string;
  enabled?: boolean;
  onChange: (value: string) => void;
  onOpen?: () => void;
}) {
  const [open, setOpen] = useState(Boolean(value));
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const changeRef = useRef(onChange);
  const openRef = useRef(onOpen);
  const valueRef = useRef(value);
  changeRef.current = onChange;
  openRef.current = onOpen;
  valueRef.current = value;
  const focusAtEnd = () => {
    requestAnimationFrame(() => {
      const input = inputRef.current;
      if (!input) return;
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    });
  };
  const reveal = (initial?: string) => {
    openRef.current?.();
    setOpen(true);
    if (initial !== undefined)
      changeRef.current(valueRef.current ? valueRef.current + initial : initial);
    focusAtEnd();
  };
  useEffect(() => {
    if (value) setOpen(true);
  }, [value]);
  useEffect(() => {
    if (!enabled) return;
    const typeAnywhere = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        isComposingKey(event) ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.key.length !== 1 ||
        event.key === " " ||
        keyboardIsOwned()
      )
        return;
      event.preventDefault();
      reveal(event.key);
    };
    window.addEventListener("keydown", typeAnywhere);
    return () => window.removeEventListener("keydown", typeAnywhere);
  }, [enabled]);
  const onKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (isComposingKey(event.nativeEvent)) return;
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    onChange("");
    setOpen(false);
    inputRef.current?.blur();
  };
  const onBlur = (event: FocusEvent<HTMLDivElement>) => {
    const next = event.relatedTarget;
    if (next instanceof Node && rootRef.current?.contains(next)) return;
    if (!value) setOpen(false);
  };
  const surfaceHooks =
    surface === "notes"
      ? { "data-notes-search": open ? "open" : "closed" }
      : { "data-tasks-search": open ? "open" : "closed" };
  const inputHooks =
    surface === "notes" ? { "data-notes-search-input": "" } : { "data-tasks-search-input": "" };
  const openHooks =
    surface === "notes" ? { "data-notes-search-open": "" } : { "data-tasks-search-open": "" };
  return (
    <div
      ref={rootRef}
      {...surfaceHooks}
      onBlur={onBlur}
      className={`relative h-7 min-w-0 overflow-hidden rounded-corner-sm transition-[width,background-color] duration-200 ease-out motion-reduce:transition-none ${open ? "w-48 bg-spot max-md:w-36" : "w-7 bg-surface"}`}
    >
      <button
        type="button"
        {...openHooks}
        aria-label={label}
        title={label}
        aria-expanded={open}
        onClick={() => reveal()}
        className={`absolute inset-0 flex items-center justify-center text-ink-2 transition-[opacity,transform] duration-150 hover:bg-spot hover:text-ink motion-reduce:transition-none ${
          open ? "pointer-events-none scale-75 opacity-0" : "scale-100 opacity-100"
        }`}
      >
        <PixelIcon name="search" size={12} />
      </button>
      <div
        className={`absolute inset-0 flex items-center gap-1.5 px-2.5 text-ink transition-opacity duration-150 motion-reduce:transition-none ${open ? "opacity-100" : "pointer-events-none opacity-0"}`}
      >
        <PixelIcon name="search" size={12} />
        <input
          ref={inputRef}
          type="search"
          {...inputHooks}
          value={value}
          tabIndex={open ? 0 : -1}
          aria-hidden={!open}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder={label}
          aria-label={label}
          className="min-w-0 flex-1 bg-transparent text-xs text-ink outline-none placeholder:text-ink-2"
        />
        {value ? (
          <button
            type="button"
            aria-label={clearLabel}
            onClick={() => {
              onChange("");
              inputRef.current?.focus();
            }}
            className="-mr-1 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-corner-sm text-ink-2 hover:bg-line hover:text-ink"
          >
            <PixelIcon name="close" size={10} />
          </button>
        ) : null}
      </div>
    </div>
  );
}
