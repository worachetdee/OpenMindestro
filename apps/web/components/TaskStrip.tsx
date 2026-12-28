"use client";
import { useMemo, useState } from "react";
import { useSchedule } from "@/components/useSchedule";
import { clockOn } from "@/lib/calendar";
import { DatePicker } from "@/components/ui/DatePicker";
import { WorkStatusTag } from "@/components/WorkIcon";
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
import { setTaskMeta, type CorpusNote, type TaskPriority } from "@/lib/corpus";
import { dueClock, formatDate, formatTime, useDatetime } from "@/lib/datetime";
import { useLang, useT } from "@/lib/i18n";
import { useCorpus } from "@/lib/store";
import { useTaskBoard } from "@/lib/useTaskBoard";
import { columnFor } from "@/lib/task-board";
import { TASK_BOARD } from "@/locales/task-board";
import { EDITOR } from "@/locales/editor";
type Seat = {
  left: number;
  right: number;
  bottom: number;
} | null;
export function priorityFlagClass(p: TaskPriority): string {
  return p === "high" ? "text-flag" : p === "medium" ? "text-ink" : "text-ink-2";
}
export function TaskStrip({ note }: { note: CorpusNote }) {
  const te = useT(EDITOR);
  const lang = useLang();
  const dt = useDatetime();
  const { notes, refresh, setStatus } = useCorpus();
  const tb = useT(TASK_BOARD);
  const columns = useTaskBoard();
  const current = columnFor(note, columns.board);
  const [failedStatus, setFailedStatus] = useState<string | null>(null);
  const { update, warning } = useSchedule();
  const [dueMenuOpen, setDueMenuOpen] = useState(false);
  const [dueMenuAt, setDueMenuAt] = useState<Seat>(null);
  const [prMenuOpen, setPrMenuOpen] = useState(false);
  const [prMenuAt, setPrMenuAt] = useState<Seat>(null);
  const [statusMenuOpen, setStatusMenuOpen] = useState(false);
  const [statusMenuAt, setStatusMenuAt] = useState<Seat>(null);
  const [goalMenuOpen, setGoalMenuOpen] = useState(false);
  const [goalMenuAt, setGoalMenuAt] = useState<Seat>(null);
  const goalNotes = useMemo(() => notes.filter((row) => row.is_goal === 1), [notes]);
  if (note.kind !== "task") return null;
  return (
    <BeltRow data-task-strip>
      <BeltField label={te("statusLabel")}>
        <BeltTrigger
          type="button"
          data-task-status={current}
          disabled={columns.saving}
          open={statusMenuOpen}
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            setStatusMenuAt({
              left: r.left,
              right: r.right,
              bottom: r.bottom,
            });
            setStatusMenuOpen((v) => !v);
          }}
        >
          <WorkStatusTag noteId={note.id} status={note.task_status} />
        </BeltTrigger>
        {statusMenuOpen && statusMenuAt && (
          <Popout
            anchor={statusMenuAt}
            align="left"
            width={BELT_MENU_WIDTH}
            onClose={() => setStatusMenuOpen(false)}
          >
            <BeltMenu
              data-task-stages
              className="max-h-[min(55dvh,20rem)] overflow-y-auto overscroll-contain"
            >
              {[{ id: "open", title: "" }, ...columns.board.columns, { id: "done", title: "" }].map(
                ({ id: st, title }) => {
                  return (
                    <BeltMenuRow
                      key={st}
                      type="button"
                      data-task-status-option={st}
                      selected={current === st}
                      disabled={columns.saving}
                      onClick={async () => {
                        setStatusMenuOpen(false);
                        setFailedStatus(null);
                        if (st === current) return;
                        if (!columns.ready && (st === "open" || st === "done"))
                          await setStatus(note.id, st);
                        else if (!(await columns.move(note, st))) setFailedStatus(note.id);
                      }}
                    >
                      <WorkStatusTag
                        status={st === "done" ? "done" : "open"}
                        stage={title ? { id: st, title } : undefined}
                      />
                    </BeltMenuRow>
                  );
                },
              )}
            </BeltMenu>
          </Popout>
        )}
        {failedStatus === note.id && columns.failed && (
          <span role="alert" className="text-xs text-flag">
            {tb("failed")}
          </span>
        )}
      </BeltField>
      <BeltDivider />
      <BeltField label={te("dueLabel")}>
        <BeltTrigger
          type="button"
          data-task-due
          open={dueMenuOpen}
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            setDueMenuAt({ left: r.left, right: r.right, bottom: r.bottom });
            setDueMenuOpen((v) => !v);
          }}
        >
          <span className="whitespace-nowrap">
            {note.due_at
              ? `${formatDate(note.due_at, lang, dt.date)}${
                  dueClock(note.due_at) !== null ? ` ${formatTime(note.due_at, lang, dt.time)}` : ""
                }`
              : te("dueNone")}
          </span>
        </BeltTrigger>

        {dueMenuOpen && dueMenuAt && (
          <Popout anchor={dueMenuAt} align="left" width="w-60" onClose={() => setDueMenuOpen(false)}>
            <DatePicker
              value={note.due_at}
              lang={lang}
              todayLabel={te("dpToday")}
              clearLabel={te("dpClear")}
              onPick={(ts) => {
                setDueMenuOpen(false);
                const clock = ts !== null && note.due_at ? dueClock(note.due_at) : null;
                const at = ts !== null && clock !== null ? clockOn(new Date(ts), clock) : ts;
                void update(note, at === null && ts !== null ? null : { due_at: at });
              }}
              minutes={note.due_at ? dueClock(note.due_at) : null}
              onMinutes={(m) => {
                if (!note.due_at) return;
                const day = new Date(note.due_at);
                const at = clockOn(day, m ?? 720);
                void update(note, at === null ? null : { due_at: at });
              }}
              onTimeSubmit={() => setDueMenuOpen(false)}
              timeLabel={te("dateTime")}
              allDayLabel={te("dpAllDay")}
            />
          </Popout>
        )}
      </BeltField>
      <BeltDivider />
      <BeltField label={te("prLabel")}>
        <BeltTrigger
          type="button"
          data-task-priority={note.priority ?? ""}
          open={prMenuOpen}
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            setPrMenuAt({ left: r.left, right: r.right, bottom: r.bottom });
            setPrMenuOpen((v) => !v);
          }}
        >
          {note.priority && <span className={`mr-0.5 ${priorityFlagClass(note.priority)}`}>⚑</span>}
          {note.priority === "high"
            ? te("prHigh")
            : note.priority === "medium"
              ? te("prMed")
              : note.priority === "low"
                ? te("prLow")
                : te("prNone")}
        </BeltTrigger>
        {prMenuOpen && prMenuAt && (
          <Popout
            anchor={prMenuAt}
            align="left"
            width={BELT_MENU_WIDTH}
            onClose={() => setPrMenuOpen(false)}
          >
            <BeltMenu>
              {(
                [
                  { p: null, msg: "prNone" },
                  { p: "low", msg: "prLow" },
                  { p: "medium", msg: "prMed" },
                  { p: "high", msg: "prHigh" },
                ] as const
              ).map(({ p, msg }) => (
                <BeltMenuRow
                  key={msg}
                  type="button"
                  data-task-priority-option={p ?? ""}
                  selected={note.priority === p}
                  muted={!p}
                  onClick={() => {
                    setPrMenuOpen(false);
                    void setTaskMeta(note.id, { priority: p }).then(() => refresh());
                  }}
                >
                  {p && <span className={`mr-0.5 ${priorityFlagClass(p)}`}>⚑</span>}
                  {te(msg)}
                </BeltMenuRow>
              ))}
            </BeltMenu>
          </Popout>
        )}
      </BeltField>
      {goalNotes.length > 0 && (
        <>
          <BeltDivider />
          <BeltField label={te("towardLabel")}>
            <BeltTrigger
              type="button"
              data-task-goal
              open={goalMenuOpen}
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                setGoalMenuAt({
                  left: r.left,
                  right: r.right,
                  bottom: r.bottom,
                });
                setGoalMenuOpen((v) => !v);
              }}
            >
              <span className="max-w-48 truncate">
                {goalNotes.find((g) => g.id === note.goal_id)?.title || te("towardNone")}
              </span>
            </BeltTrigger>
            {goalMenuOpen && goalMenuAt && (
              <Popout
                anchor={goalMenuAt}
                align="left"
                width={BELT_MENU_WIDTH}
                onClose={() => setGoalMenuOpen(false)}
              >
                <BeltMenu className="max-h-[calc(100vh-2rem)] overflow-y-auto">
                  <BeltMenuRow
                    type="button"
                    data-task-goal-option=""
                    selected={!note.goal_id}
                    muted
                    onClick={() => {
                      setGoalMenuOpen(false);
                      void setTaskMeta(note.id, { goal_id: null }).then(() => refresh());
                    }}
                  >
                    {te("towardNone")}
                  </BeltMenuRow>
                  {goalNotes.map((g) => (
                    <BeltMenuRow
                      key={g.id}
                      type="button"
                      data-task-goal-option={g.title}
                      selected={note.goal_id === g.id}
                      onClick={() => {
                        setGoalMenuOpen(false);
                        void setTaskMeta(note.id, { goal_id: g.id }).then(() => refresh());
                      }}
                      className="min-w-0"
                    >
                      <span className="truncate">{g.title || te("untitled")}</span>
                    </BeltMenuRow>
                  ))}
                </BeltMenu>
              </Popout>
            )}
          </BeltField>
        </>
      )}
      {warning}
    </BeltRow>
  );
}
