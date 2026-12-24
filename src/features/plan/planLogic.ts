import { addDays } from "@/features/workout/workoutMetrics";
import type { HabitLogRecord, HabitRecord, TaskItem, TaskRecurrence } from "@/types/domain";

export const RECURRENCE_LABELS: Record<TaskRecurrence, string> = {
  daily: "매일",
  weekdays: "평일",
  weekly: "매주",
  monthly: "매월",
};

export const WEEKDAY_LABELS = ["일", "월", "화", "수", "목", "금", "토"];

/** 반복 할 일의 다음 날짜. 완료 시 다음 회차를 만들 때 쓴다. */
export function getNextOccurrence(task: TaskItem): string | undefined {
  if (!task.recurrence) return undefined;
  const from = task.scheduledDate;
  let next: string | undefined;

  if (task.recurrence === "daily") next = addDays(from, 1);
  if (task.recurrence === "weekdays") {
    next = addDays(from, 1);
    while ([0, 6].includes(new Date(`${next}T00:00:00`).getDay())) next = addDays(next, 1);
  }
  if (task.recurrence === "weekly") {
    const days = task.recurrenceDays?.length ? [...task.recurrenceDays].sort() : [new Date(`${from}T00:00:00`).getDay()];
    next = addDays(from, 1);
    for (let guard = 0; guard < 8 && !days.includes(new Date(`${next}T00:00:00`).getDay()); guard += 1) next = addDays(next, 1);
  }
  if (task.recurrence === "monthly") {
    const date = new Date(`${from}T00:00:00`);
    const day = date.getDate();
    const target = new Date(date.getFullYear(), date.getMonth() + 1, 1);
    const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
    target.setDate(Math.min(day, lastDay));
    next = `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, "0")}-${String(target.getDate()).padStart(2, "0")}`;
  }

  if (next && task.recurrenceUntil && next > task.recurrenceUntil) return undefined;
  return next;
}

/** 다음 회차 할 일. 기록(완료 이력)은 원본에 남고 새 행이 생긴다. */
export function buildNextRecurringTask(task: TaskItem): TaskItem | undefined {
  const nextDate = getNextOccurrence(task);
  if (!nextDate) return undefined;
  const span = task.dueDate ? daysBetween(task.scheduledDate, task.dueDate) : 0;
  return {
    ...task,
    id: `task-${Date.now()}`,
    status: "todo",
    scheduledDate: nextDate,
    dueDate: span > 0 ? addDays(nextDate, span) : undefined,
    completedAt: undefined,
    deferredCount: 0,
  };
}

export function daysBetween(from: string, to: string) {
  return Math.round((new Date(`${to}T00:00:00`).getTime() - new Date(`${from}T00:00:00`).getTime()) / 86400000);
}

export function isOpen(task: TaskItem) {
  return task.status !== "done" && task.status !== "skipped";
}

const PRIORITY_ORDER = { high: 0, normal: 1, low: 2 } as const;

export function compareTasks(a: TaskItem, b: TaskItem) {
  return (
    Number(!isOpen(a)) - Number(!isOpen(b)) ||
    PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] ||
    (a.startTime ?? "99").localeCompare(b.startTime ?? "99") ||
    a.title.localeCompare(b.title, "ko")
  );
}

/** 습관이 그 요일에 예정돼 있는지 */
export function isHabitScheduled(habit: HabitRecord, dateKey: string) {
  if (!habit.scheduleDays?.length) return true;
  return habit.scheduleDays.includes(new Date(`${dateKey}T00:00:00`).getDay());
}

/** 오늘부터 거꾸로, 예정된 날을 연속으로 지킨 일수. 오늘 아직 안 했으면 어제부터 센다. */
export function habitStreak(habit: HabitRecord, logs: HabitLogRecord[], today: string) {
  const done = new Set(logs.filter((log) => log.habitId === habit.id).map((log) => log.date));
  let cursor = done.has(today) ? today : addDays(today, -1);
  let streak = 0;
  for (let guard = 0; guard < 730; guard += 1) {
    if (isHabitScheduled(habit, cursor)) {
      if (!done.has(cursor)) break;
      streak += 1;
    }
    cursor = addDays(cursor, -1);
  }
  return streak;
}

/** 최근 n일 달성률(예정일 기준) */
export function habitRate(habit: HabitRecord, logs: HabitLogRecord[], today: string, days = 28) {
  const done = new Set(logs.filter((log) => log.habitId === habit.id).map((log) => log.date));
  let scheduled = 0;
  let hit = 0;
  for (let index = 0; index < days; index += 1) {
    const date = addDays(today, -index);
    if (!isHabitScheduled(habit, date)) continue;
    scheduled += 1;
    if (done.has(date)) hit += 1;
  }
  return scheduled ? hit / scheduled : 0;
}
