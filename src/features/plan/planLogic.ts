import { addDays } from "@/features/calendar/dateUtils";
import type { HabitLogRecord, HabitRecord, TaskItem, TaskRecurrence } from "@/types/domain";

export const RECURRENCE_LABELS: Record<TaskRecurrence, string> = {
  daily: "매일",
  weekdays: "평일",
  weekly: "매주",
  monthly: "매월",
};

export const WEEKDAY_LABELS = ["일", "월", "화", "수", "목", "금", "토"];

/** 반복 할 일의 다음 날짜. 완료 시 다음 회차를 만들 때 쓴다. */
function getNextOccurrence(task: TaskItem): string | undefined {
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

function daysBetween(from: string, to: string) {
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

/** 같은 반복 할 일 묶음(완료하면 새 회차가 생기므로 이름·반복 규칙이 같은 행들)인지 */
function sameSeries(a: TaskItem, b: TaskItem) {
  return !a.parentTaskId && !b.parentTaskId && a.recurrence === b.recurrence && a.title.trim() === b.title.trim();
}

/** 반복 할 일을 습관으로 옮길 때의 요일. 매일은 비워 두고(매일), 평일은 월–금. */
export function habitDaysFromRecurrence(task: TaskItem): number[] | undefined {
  if (task.recurrence === "weekdays") return [1, 2, 3, 4, 5];
  if (task.recurrence === "weekly") return task.recurrenceDays?.length ? [...task.recurrenceDays].sort() : [new Date(`${task.scheduledDate}T00:00:00`).getDay()];
  return undefined;
}

/**
 * 습관에 더 가까운 반복 할 일: 매일·평일·매주 반복이고, 마감·금액이 없는 것.
 * 같은 묶음은 하나로 보고, 이미 같은 이름의 습관이 있으면 뺀다.
 */
export function findHabitLikeTasks(tasks: TaskItem[], habits: HabitRecord[]) {
  const habitNames = new Set(habits.filter((habit) => !habit.isArchived).map((habit) => habit.name.trim()));
  const seen: TaskItem[] = [];
  for (const task of tasks) {
    if (!isOpen(task) || task.parentTaskId || !task.recurrence || task.recurrence === "monthly") continue;
    if (task.expenseAmount || (task.dueDate && task.dueDate !== task.scheduledDate) || habitNames.has(task.title.trim())) continue;
    if (seen.some((item) => sameSeries(item, task))) continue;
    seen.push(task);
  }
  return seen.map((task) => ({ task, doneCount: tasks.filter((item) => sameSeries(item, task) && item.status === "done").length }));
}

/** 습관으로 옮기기: 만들 습관, 습관 기록으로 옮길 완료 날짜, 정리할 남은 회차 */
export function planHabitConversion(task: TaskItem, tasks: TaskItem[]) {
  const series = tasks.filter((item) => sameSeries(item, task));
  // 회차마다 예정일에 한 것으로 본다(습관은 날짜 단위로 센다).
  const doneDates = [...new Set(series.filter((item) => item.status === "done").map((item) => item.scheduledDate))].sort();
  const scheduleDays = habitDaysFromRecurrence(task);
  return {
    habit: { name: task.title.trim(), scheduleDays, targetPerWeek: scheduleDays?.length ?? 7 },
    logDates: doneDates,
    openTaskIds: series.filter(isOpen).map((item) => item.id),
  };
}
