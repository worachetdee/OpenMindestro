"use client";
import type { ComponentProps } from "react";
import { useRouter } from "@/lib/router";
export const LINKS = [
  { key: "notes", href: "/notes" },
  { key: "mind", href: "/mind", icon: "north-star" },
] as const;

export function Link({ href, onClick, ...rest }: ComponentProps<"a"> & { href: string }) {
  const router = useRouter();
  return (
    <a
      {...rest}
      href={href}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
          return;
        e.preventDefault();
        router.push(href);
      }}
    />
  );
}
