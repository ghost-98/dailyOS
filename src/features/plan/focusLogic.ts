import { addDays } from "@/features/calendar/dateUtils";
import { compareTasks, isOpen } from "@/features/plan/planLogic";
import type { TaskItem } from "@/types/domain";

export const FOCUS_LIMIT = 3;

/** 오늘 집중할 후보: 오늘까지 예정된(밀린 일 포함) 남은 일. 하위 할 일은 뺀다. */
export function focusCandidates(tasks: TaskItem[], today: string) {
  return tasks.filter((task) => !task.parentTaskId && isOpen(task) && task.scheduledDate <= today);
}

/**
 * 고르지 않았을 때 추천하는 세 가지.
 * 어제 집중했는데 못 끝낸 일 → 중요 표시 → 마감이 가까운 일 → 여러 번 미룬 일 순서.
 */
export function suggestFocus(tasks: TaskItem[], today: string, yesterdayIds: string[] = []) {
  const carried = new Set(yesterdayIds);
  const score = (task: TaskItem) => {
    let value = 0;
    if (carried.has(task.id)) value += 100;
    if (task.priority === "high") value += 40;
    if (task.priority === "low") value -= 20;
    const due = task.dueDate ?? task.scheduledDate;
    if (due < today) value += 25;
    else if (due === today) value += 20;
    else if (due <= addDays(today, 2)) value += 10;
    value += Math.min(task.deferredCount, 5) * 4;
    return value;
  };
  return focusCandidates(tasks, today)
    .map((task) => ({ task, score: score(task) }))
    .sort((a, b) => b.score - a.score || compareTasks(a.task, b.task))
    .slice(0, FOCUS_LIMIT)
    .map((item) => item.task);
}

/** 저장된 id를 할 일로 바꾼다. 지워진 할 일은 빠진다. */
export function resolveFocus(ids: string[], tasks: TaskItem[]) {
  const byId = new Map(tasks.map((task) => [task.id, task]));
  return ids.map((id) => byId.get(id)).filter((task): task is TaskItem => Boolean(task));
}
