"use client";
import { useEffect, useState } from "react";
import { AVATAR_FORMS, readAvatarForm } from "@/components/AvatarNode";
import { DraftNode } from "@/components/DraftNode";
import { EV } from "@/lib/events";
export function HeaderNode() {
  const [face, setFace] = useState(0);
  useEffect(() => {
    const sync = () => setFace(readAvatarForm());
    sync();
    window.addEventListener(EV.avatar, sync);
    return () => window.removeEventListener(EV.avatar, sync);
  }, []);
  return (
    <div
      data-header-node
      aria-hidden
      className={AVATAR_FORMS[face]?.phantom ? "-mt-[2px]" : "-mt-[8px]"}
    >
      <DraftNode form={face} size={44} />
    </div>
  );
}
