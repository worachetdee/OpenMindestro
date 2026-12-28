"use client";
import { useEffect, useState } from "react";
import { observeBackground, type BackgroundEffect } from "@/lib/background";
import { GreetingBackdrop } from "./GreetingBackdrop";
import { useWorkspaceCovered } from "@/lib/workspace-visibility";
import { Snowing } from "./Snowing";
export function AmbientBackground() {
  const [effect, setEffect] = useState<BackgroundEffect>("none");
  useEffect(() => observeBackground(setEffect), []);
  const covered = useWorkspaceCovered();
  if (covered || effect === "none") return null;
  return (
    <div
      data-ambient-background
      data-background-effect={effect}
      aria-hidden
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      {effect === "particles" ? <GreetingBackdrop faded={false} ambient /> : <Snowing />}
    </div>
  );
}
