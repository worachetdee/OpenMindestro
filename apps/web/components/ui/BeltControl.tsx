"use client";
import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from "react";
import { PixelIcon } from "@/components/PixelIcon";
import { BTN, MENU } from "@/lib/ui";
export const BELT_MENU_WIDTH = "w-48";
export function BeltRow({ className = "", ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      {...props}
      className={`mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs ${className}`}
    />
  );
}
export function BeltField({
  label,
  children,
  className = "",
}: {
  label: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`relative flex min-w-0 items-center gap-1.5 ${className}`}>
      <span className="shrink-0 text-ink-2">{label}</span>
      {children}
    </div>
  );
}
export function BeltDivider() {
  return <span aria-hidden className="h-4 w-px shrink-0 bg-line" />;
}
export function BeltTrigger({
  open = false,
  children,
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  open?: boolean;
}) {
  return (
    <button
      {...props}
      type={props.type ?? "button"}
      aria-expanded={open}
      className={`inline-flex h-6 min-w-0 items-center gap-1 rounded-corner-sm border border-transparent px-2 text-xs leading-[18px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-bg ${
        open ? "bg-line text-ink" : "bg-spot text-ink-2 hover:bg-line hover:text-ink"
      } ${className}`}
    >
      {children}
      <span aria-hidden className="ml-0.5 inline-flex shrink-0 translate-y-px text-ink-2">
        <PixelIcon name="chevronDown" size={12} />
      </span>
    </button>
  );
}
export function BeltMenu({ children, className = "", ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div {...props} className={`${MENU.group} text-xs ${className}`}>
      {children}
    </div>
  );
}
export function BeltMenuRow({
  selected = false,
  muted = false,
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  selected?: boolean;
  muted?: boolean;
}) {
  return (
    <button
      {...props}
      type={props.type ?? "button"}
      aria-pressed={props["aria-pressed"] ?? selected}
      className={`${BTN.actionRow} flex min-h-7 items-center gap-2 ${
        selected ? "bg-spot text-ink" : muted ? "text-ink-2 hover:text-ink" : "text-ink"
      } ${className}`}
    />
  );
}
