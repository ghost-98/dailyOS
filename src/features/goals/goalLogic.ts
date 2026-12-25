import { addDays, formatDateKey, getWeekStart } from "@/features/calendar/dateUtils";
import type { PeriodSummary } from "@/features/insights/dailyMetrics";
import type { GoalMetric, GoalRecord } from "@/types/domain";

export type GoalDefinition = {
  metric: GoalMetric;
  label: string;
  period: GoalRecord["period"];
  /** 이상이면 달성(atLeast) / 이하면 지킴(atMost) */
  direction: "atLeast" | "atMost";
  unit: string;
  step: number;
  placeholder: string;
  read: (summary: PeriodSummary) => number | undefined;
  format: (value: number) => string;
};

export const GOAL_DEFINITIONS: GoalDefinition[] = [
  { metric: "workouts", label: "운동", period: "week", direction: "atLeast", unit: "회", step: 1, placeholder: "3", read: (s) => s.workoutCount, format: (v) => `${v}회` },
  { metric: "tasks", label: "할 일 완료", period: "week", direction: "atLeast", unit: "개", step: 1, placeholder: "10", read: (s) => s.tasksDone, format: (v) => `${v}개` },
  { metric: "sleep", label: "평균 수면", period: "week", direction: "atLeast", unit: "시간", step: 0.5, placeholder: "7", read: (s) => (s.avgSleepMinutes ? Math.round((s.avgSleepMinutes / 60) * 10) / 10 : undefined), format: (v) => `${v}시간` },
  { metric: "spend", label: "지출 예산", period: "month", direction: "atMost", unit: "원", step: 10000, placeholder: "800000", read: (s) => s.totalSpend, format: (v) => (v >= 10000 ? `${Math.round(v / 1000) / 10}만원` : `${v.toLocaleString("ko-KR")}원`) },
];

export function goalPeriodRange(period: GoalRecord["period"], today = formatDateKey(new Date())) {
  if (period === "week") {
    const start = getWeekStart(today);
    return { start, end: today, fullEnd: addDays(start, 6) };
  }
  const start = `${today.slice(0, 7)}-01`;
  const date = new Date(`${start}T00:00:00`);
  return { start, end: today, fullEnd: formatDateKey(new Date(date.getFullYear(), date.getMonth() + 1, 0)) };
}

export type GoalProgress = {
  goal: GoalRecord;
  definition: GoalDefinition;
  current: number;
  /** 0~1 막대 길이. atMost는 사용한 비율. */
  ratio: number;
  state: "done" | "onTrack" | "behind" | "over";
  text: string;
};

/** 기간이 얼마나 지났는지(0~1)와 비교해 페이스를 판단한다. */
export function evaluateGoal(goal: GoalRecord, summary: PeriodSummary, elapsed: number): GoalProgress | null {
  const definition = GOAL_DEFINITIONS.find((item) => item.metric === goal.metric);
  if (!definition || goal.target <= 0) return null;
  const current = definition.read(summary) ?? 0;
  const ratio = Math.min(1, current / goal.target);
  if (definition.direction === "atMost") {
    const state = current > goal.target ? "over" : current / goal.target > elapsed + 0.1 ? "behind" : "onTrack";
    const left = goal.target - current;
    return { goal, definition, current, ratio, state, text: left >= 0 ? `${definition.format(left)} 남음` : `${definition.format(-left)} 초과` };
  }
  // 평균 수면은 누적이 아니라 평균이므로 페이스 대신 바로 비교한다.
  const paced = goal.metric === "sleep" ? 1 : Math.max(elapsed, 0.01);
  const state = current >= goal.target ? "done" : current / goal.target >= paced - 0.15 ? "onTrack" : "behind";
  return { goal, definition, current, ratio, state, text: state === "done" ? "달성" : `${definition.format(current)} / ${definition.format(goal.target)}` };
}
