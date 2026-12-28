"use client";
import { useDeadlineClock } from "@/lib/useDeadlineClock";
import { isTaskLate } from "@/lib/task-deadline";
import { useMemo, useSyncExternalStore } from "react";
import type { MouseEvent } from "react";
import { PixelIcon } from "@/components/PixelIcon";
import { priorityFlagClass } from "@/components/TaskStrip";
import { WorkIcon } from "@/components/WorkIcon";
import type { CorpusNote } from "@/lib/corpus";
import { formatDate, useDatetime } from "@/lib/datetime";
import { useLang, useT } from "@/lib/i18n";
import { useCorpus } from "@/lib/store";
import { timeAgoShort } from "@/lib/time";
import { EDITOR } from "@/locales/editor";
import { NOTES } from "@/locales/notes";
const subscribeClock = () => () => {};
const clientClock = () => true;
const serverClock = () => false;
export function GoalTaskRow({
  note,
  onOpen,
  onContextMenu,
  now = Date.now(),
}: {
  note: CorpusNote;
  onOpen: (id: string) => void;
  onContextMenu?: (event: MouseEvent<HTMLButtonElement>, note: CorpusNote) => void;
  now?: number;
}) {
  const te = useT(EDITOR);
  const lang = useLang();
  const dt = useDatetime();
  const clockReady = useSyncExternalStore(subscribeClock, clientClock, serverClock);
  const done = note.task_status === "done";
  const late = clockReady && !done && isTaskLate(note.due_at, now);
  return (
    <button
      type="button"
      data-goal-task={note.title}
      data-note-anchor={note.id}
      onClick={() => onOpen(note.id)}
      onContextMenu={
        onContextMenu
          ? (event) => {
              event.preventDefault();
              onContextMenu(event, note);
            }
          : undefined
      }
      className="flex min-h-9 w-full min-w-0 items-center gap-2 rounded-corner px-2 py-1 text-left hover:bg-spot"
    >
      <WorkIcon goal={note.is_goal === 1} noteId={note.id} status={note.task_status} />
      <span
        className={`min-w-0 flex-1 truncate text-sm ${done ? "text-ink-2 line-through" : "text-ink"}`}
      >
        {note.title || te("untitled")}
      </span>
      {note.priority && (
        <span
          data-goal-priority={note.priority}
          className={`shrink-0 text-3xs ${priorityFlagClass(note.priority)}`}
        >
          ⚑
        </span>
      )}
      {note.due_at !== null && (
        <span
          data-goal-due
          className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-3xs ${late ? "text-flag" : "text-ink-2"}`}
        >
          <PixelIcon name="event" size={11} />
          {clockReady ? formatDate(note.due_at, lang, dt.date, { year: false }) : "—"}
        </span>
      )}
      <span className="shrink-0 text-3xs text-ink-2">
        {clockReady ? timeAgoShort(note.updated_at) : "—"}
      </span>
    </button>
  );
}
export function GoalTaskSection({
  goal,
  onOpen,
  className = "",
}: {
  goal: CorpusNote;
  onOpen: (id: string) => void;
  className?: string;
}) {
  const { notes } = useCorpus();
  const tasks = useMemo(
    () =>
      notes
        .filter((note) => note.kind === "task" && note.id !== goal.id && note.goal_id === goal.id)
        .sort(
          (a, b) =>
            Number(a.task_status === "done") - Number(b.task_status === "done") ||
            (a.due_at ?? Number.POSITIVE_INFINITY) - (b.due_at ?? Number.POSITIVE_INFINITY) ||
            b.updated_at - a.updated_at,
        ),
    [goal.id, notes],
  );
  if (goal.is_goal !== 1) return null;
  return <GoalTaskList goalId={goal.id} tasks={tasks} onOpen={onOpen} className={className} />;
}
export function GoalTaskList({
  goalId,
  tasks,
  onOpen,
  className = "",
}: {
  goalId: string;
  tasks: CorpusNote[];
  onOpen: (id: string) => void;
  className?: string;
}) {
  const te = useT(EDITOR);
  const tn = useT(NOTES);
  const done = tasks.filter((task) => task.task_status === "done").length;
  const pct = tasks.length === 0 ? 0 : Math.round((done / tasks.length) * 100);
  const now = useDeadlineClock();
  return (
    <section data-goal-task-section={goalId} className={`${className} border-t border-line pt-3`}>
      <div className="flex items-center gap-2 px-1">
        <h3 className="font-display text-sm font-medium text-ink">{tn("tasks")}</h3>
        <span data-goal-task-count className="text-2xs text-ink-2">
          {te("goalProgress", { done, all: tasks.length })}
        </span>
        <span className="flex-1" />
        <span className="text-2xs text-ink-2">{pct}%</span>
      </div>
      <div
        data-goal-task-progress={pct}
        aria-hidden
        className="mx-1 mt-2 h-1 overflow-hidden rounded-full bg-line"
      >
        <div
          className="h-full rounded-full bg-done transition-[width] duration-300 ease-out motion-reduce:transition-none"
          style={{ width: `${pct}%` }}
        />
      </div>
      <div className="mt-1.5 flex flex-col">
        {tasks.map((task) => (
          <GoalTaskRow key={task.id} note={task} onOpen={onOpen} now={now} />
        ))}
        {tasks.length === 0 && (
          <p data-goal-task-empty className="px-2 py-1.5 text-xs text-ink-2">
            {te("goalEmptyTasks")}
          </p>
        )}
      </div>
    </section>
  );
}
