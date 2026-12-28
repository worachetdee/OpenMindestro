"use client";
import { forwardRef, type ButtonHTMLAttributes } from "react";
export type SwitchProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "aria-checked" | "aria-pressed" | "role"
> & {
  checked: boolean;
};
export const Switch = forwardRef<HTMLButtonElement, SwitchProps>(function Switch(
  { checked, disabled, className = "", ...props },
  ref,
) {
  return (
    <button
      {...props}
      ref={ref}
      type={props.type ?? "button"}
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      data-switch
      data-switch-state={checked ? "on" : "off"}
      className={`relative inline-flex h-5 w-8 shrink-0 items-center rounded-full border p-0.5 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-bg disabled:cursor-default disabled:opacity-40 motion-reduce:transition-none ${
        checked ? "border-ink bg-ink" : "border-line-strong bg-line"
      } ${className}`}
    >
      <span
        aria-hidden
        data-switch-thumb
        className={`h-3.5 w-3.5 rounded-full transition-[transform,background-color] duration-150 motion-reduce:transition-none ${checked ? "translate-x-3 bg-bg" : "translate-x-0 bg-surface"}`}
      />
    </button>
  );
});
