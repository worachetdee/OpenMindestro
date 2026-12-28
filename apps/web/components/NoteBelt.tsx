"use client";
import { useState } from "react";
import { FolderPicker } from "@/components/FolderPicker";
import { PixelIcon } from "@/components/PixelIcon";
import { WorkTypeIcon } from "@/components/WorkIcon";
import {
  BELT_MENU_WIDTH,
  BeltDivider,
  BeltField,
  BeltMenu,
  BeltMenuRow,
  BeltRow,
  BeltTrigger,
} from "@/components/ui/BeltControl";
import { Popout } from "@/components/ui/Popout";
import type { CorpusNote, WorkType } from "@/lib/corpus";
import { useCorpus } from "@/lib/store";
import { useT } from "@/lib/i18n";
import { EDITOR } from "@/locales/editor";
export function NoteBelt({ note }: { note: CorpusNote }) {
  const te = useT(EDITOR);
  const { setType } = useCorpus();
  const isTask = note.kind === "task";
  const currentType: WorkType = note.is_goal === 1 ? "goal" : isTask ? "task" : "note";
  const [pickAt, setPickAt] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const [typeAt, setTypeAt] = useState<{
    left: number;
    right: number;
    bottom: number;
  } | null>(null);
  const typeLabel = (type: WorkType) =>
    te(type === "note" ? "typeNote" : type === "task" ? "typeTask" : "typeGoal");
  const typeFace = (type: WorkType) => (
    <>
      {type === "note" ? (
        <span aria-hidden className="inline-flex shrink-0 items-center text-ink-2">
          <PixelIcon name="file" size={11} />
        </span>
      ) : (
        <WorkTypeIcon goal={type === "goal"} size={11} />
      )}
      <span>{typeLabel(type)}</span>
    </>
  );
  return (
    <BeltRow data-note-belt>
      <BeltField label={te("typeLabel")}>
        <BeltTrigger
          type="button"
          data-note-kind={currentType}
          title={te("typePickerTitle")}
          open={Boolean(typeAt)}
          onClick={(event) => {
            const r = event.currentTarget.getBoundingClientRect();
            setTypeAt(typeAt ? null : { left: r.left, right: r.right, bottom: r.bottom });
          }}
        >
          {typeFace(currentType)}
        </BeltTrigger>
        {typeAt && (
          <Popout anchor={typeAt} align="left" width={BELT_MENU_WIDTH} onClose={() => setTypeAt(null)}>
            <BeltMenu>
              {(["note", "task", "goal"] as const).map((type) => (
                <BeltMenuRow
                  key={type}
                  type="button"
                  data-note-type-option={type}
                  selected={currentType === type}
                  onClick={() => {
                    setTypeAt(null);
                    void setType(note.id, type);
                  }}
                >
                  {typeFace(type)}
                </BeltMenuRow>
              ))}
            </BeltMenu>
          </Popout>
        )}
      </BeltField>
      <BeltDivider />

      <BeltField label={te("projectLabel")}>
        <BeltTrigger
          type="button"
          data-note-project={note.folder ?? ""}
          title={te("folderRow")}
          open={Boolean(pickAt)}
          onClick={(event) => {
            const r = event.currentTarget.getBoundingClientRect();
            setPickAt(pickAt ? null : { x: Math.round(r.left), y: Math.round(r.bottom + 8) });
          }}
        >
          <span className="max-w-40 truncate">{note.folder || te("noFolder")}</span>
        </BeltTrigger>
      </BeltField>
      {pickAt && (
        <FolderPicker
          x={pickAt.x}
          y={pickAt.y}
          noteId={note.id}
          currentFolder={note.folder}
          onClose={() => setPickAt(null)}
          width={BELT_MENU_WIDTH}
        />
      )}
    </BeltRow>
  );
}
