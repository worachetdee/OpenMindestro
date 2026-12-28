"use client";
import {
  useId,
  useState,
  useRef,
  type ReactNode,
  type Ref,
  type InputHTMLAttributes,
  type SelectHTMLAttributes,
} from "react";
import { isComposingKey } from "@/lib/keyboard";
import { SuggestionList } from "./Popout";
import { PixelIcon } from "@/components/PixelIcon";
export const FORM_CONTROL =
  "w-full min-w-0 border border-line-strong bg-transparent px-2 py-1.5 text-sm leading-5 text-ink outline-none placeholder:text-ink-2 focus-visible:border-ink focus-visible:ring-1 focus-visible:ring-ink disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-flag";

// Keep native option selection and keyboard behavior. WebKit needs appearance-none
// to respect the field height. The icon never intercepts a tap on the control.
export function SelectControl({ className = "", ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <span className="relative block min-w-0" data-select-control>
      <select
        {...props}
        className={`${FORM_CONTROL} block min-h-[34px] appearance-none truncate pr-8 ${className}`}
      />
      <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-ink-2">
        <PixelIcon name="chevronDown" size={14} />
      </span>
    </span>
  );
}

type FieldProps = {
  label: string;
  hint?: ReactNode;
  error?: ReactNode;
  className?: string;
};
export function TextField({
  label,
  hint,
  error,
  className = "",
  id: suppliedId,
  trailing,
  ...props
}: FieldProps &
  InputHTMLAttributes<HTMLInputElement> & {
    ref?: Ref<HTMLInputElement>;
    trailing?: ReactNode;
  }) {
  const generated = useId();
  const id = suppliedId ?? generated;
  const described =
    [props["aria-describedby"], hint ? `${id}-hint` : null, error ? `${id}-error` : null]
      .filter(Boolean)
      .join(" ") || undefined;
  const input = (
    <input
      {...props}
      id={id}
      aria-describedby={described}
      aria-invalid={error ? true : props["aria-invalid"]}
      className={`${FORM_CONTROL} ${trailing ? "pr-8" : "mt-1"}`}
    />
  );
  return (
    <div className={`min-w-0 ${className}`} data-form-field>
      <label htmlFor={id} className="block text-xs leading-4 text-ink-2">
        {label}
      </label>
      {trailing ? (
        <div className="relative mt-1">
          {input}
          {trailing}
        </div>
      ) : (
        input
      )}
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-xs leading-relaxed text-ink-2">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1 text-xs leading-relaxed text-flag">
          {error}
        </p>
      )}
    </div>
  );
}

/** Free text remains a valid choice even when there are existing destinations. */
export function SuggestionField({
  options,
  value,
  onValue,
  label,
  disabled,
  ...props
}: FieldProps & {
  options: readonly string[];
  value: string;
  onValue: (value: string) => void;
  disabled?: boolean;
  maxLength?: number;
}) {
  const id = useId();
  const field = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState<string | null>(null);
  const [active, setActive] = useState(-1);
  const matches = query ? options.filter((name) => name.toLowerCase().includes(query)) : options;
  const open = query !== null && !!matches.length && !disabled;
  const close = () => setQuery(null);
  const choose = (name: string) => {
    onValue(name);
    close();
    field.current?.focus({ preventScroll: true });
  };
  return (
    <>
      <TextField
        {...props}
        ref={field}
        label={label}
        value={value}
        disabled={disabled}
        autoComplete="off"
        role={options.length ? "combobox" : undefined}
        aria-autocomplete={options.length ? "list" : undefined}
        aria-expanded={options.length ? open : undefined}
        aria-controls={open ? id : undefined}
        aria-activedescendant={open && matches[active] ? `${id}-${active}` : undefined}
        onChange={({ target }) => {
          onValue(target.value);
          setActive(-1);
          setQuery(target.value.trim().toLowerCase());
        }}
        onKeyDown={(event) => {
          if (isComposingKey(event.nativeEvent) || !options.length) return;
          const key = event.key;
          if (key === "ArrowDown" || key === "ArrowUp") {
            event.preventDefault();
            if (!open) setQuery("");
            const count = open ? matches.length : options.length;
            const start = !open || active < 0;
            setActive(
              key === "ArrowDown"
                ? start
                  ? 0
                  : (active + 1) % count
                : start
                  ? count - 1
                  : (active + count - 1) % count,
            );
          } else if (open && key === "Enter" && matches[active]) {
            event.preventDefault();
            choose(matches[active]);
          } else if (key === "Tab") close();
        }}
        trailing={
          options.length > 0 && (
            <button
              type="button"
              tabIndex={-1}
              disabled={disabled}
              className="absolute inset-y-0 right-0 flex w-8 items-center justify-center text-ink-2 hover:text-ink"
              aria-label={label}
              aria-expanded={open}
              aria-controls={open ? id : undefined}
              aria-haspopup="listbox"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                field.current?.focus({ preventScroll: true });
                setActive(-1);
                setQuery(open ? null : "");
              }}
            >
              <PixelIcon name="chevronDown" size={14} />
            </button>
          )
        }
      />
      {open && field.current?.parentElement && (
        <SuggestionList
          owner={field.current.parentElement}
          anchor={field.current}
          width="w-56"
          id={id}
          label={label}
          items={matches}
          active={active}
          setActive={setActive}
          itemKey={(name) => name}
          render={(name) => name}
          choose={choose}
          onClose={close}
        />
      )}
    </>
  );
}
