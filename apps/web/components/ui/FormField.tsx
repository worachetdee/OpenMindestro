"use client";
import { useId, type ReactNode, type Ref, type InputHTMLAttributes } from "react";
export const FORM_CONTROL =
  "w-full min-w-0 border border-line-strong bg-transparent px-2 py-1.5 text-sm leading-5 text-ink outline-none placeholder:text-ink-2 focus-visible:border-ink focus-visible:ring-1 focus-visible:ring-ink disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-flag";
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
  ...props
}: FieldProps &
  InputHTMLAttributes<HTMLInputElement> & {
    ref?: Ref<HTMLInputElement>;
  }) {
  const generated = useId();
  const id = suppliedId ?? generated;
  const described =
    [props["aria-describedby"], hint ? `${id}-hint` : null, error ? `${id}-error` : null]
      .filter(Boolean)
      .join(" ") || undefined;
  return (
    <div className={`min-w-0 ${className}`} data-form-field>
      <label htmlFor={id} className="block text-xs leading-4 text-ink-2">
        {label}
      </label>
      <input
        {...props}
        id={id}
        aria-describedby={described}
        aria-invalid={error ? true : props["aria-invalid"]}
        className={`mt-1 ${FORM_CONTROL}`}
      />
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
