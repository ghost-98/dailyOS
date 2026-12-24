/**
 * 인사이트 통계 계층.
 * 원천 기록을 날짜별 확정 지표로 바꾼다. AI는 원본 행이 아니라 이 지표를 읽고 해석만 한다.
 */
import { parseCompanions } from "@/features/records/people/recordPeople";
import { addDays } from "@/features/workout/workoutMetrics";
import type { RecordDataSnapshot } from "@/features/records/state/recordsDataLoader";
import type { DailyCheckinRecord, HabitLogRecord, HabitRecord } from "@/types/domain";
import { isHabitScheduled } from "@/features/plan/planLogic";

export type InsightSources = RecordDataSnapshot & {
  checkins: DailyCheckinRecord[];
  habits: HabitRecord[];
  habitLogs: HabitLogRecord[];
};

export type DailyMetric = {
  date: string;
  weekday: number;
  bedTime?: string;
  wakeTime?: string;
  sleepMinutes?: number;
  mood?: number;
  energy?: number;
  stress?: number;
  focus?: number;
  sleepQuality?: number;
  activityMood?: number;
  activityCount: number;
  categoryMinutes: Record<string, number>;
  spend: number;
  income: number;
  workoutMinutes: number;
  workoutCount: number;
  tasksPlanned: number;
  tasksDone: number;
  habitsScheduled: number;
  habitsDone: number;
  people: string[];
  places: string[];
  logCount: number;
  photoCount: number;
  weightKg?: number;
  highlight?: string;
  tags: string[];
};

const toMinutes = (time?: string) => {
  if (!time) return undefined;
  const [hour, minute] = time.split(":").map(Number);
  return Number.isFinite(hour) ? hour * 60 + (minute || 0) : undefined;
};

/** 기상일 기준 수면: 전날 저녁(또는 당일 새벽) 취침 → 당일 기상 */
function deriveSleep(sources: InsightSources, date: string) {
  const wake = sources.activities
    .filter((item) => item.date === date && (item.category === "기상" || item.title === "기상") && item.startTime)
    .sort((a, b) => (a.startTime ?? "").localeCompare(b.startTime ?? ""))[0];
  if (!wake?.startTime) return {};
  const wakeMin = toMinutes(wake.startTime) ?? 0;
  const previous = addDays(date, -1);
  const beds = sources.activities.filter((item) => (item.category === "취침" || item.title === "취침") && item.startTime && (
    (item.date === previous && (toMinutes(item.startTime) ?? 0) >= 12 * 60) || (item.date === date && (toMinutes(item.startTime) ?? 0) < wakeMin)
  ));
  const bed = beds.sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime)).pop();
  if (!bed?.startTime) return { wakeTime: wake.startTime };
  const bedMin = toMinutes(bed.startTime) ?? 0;
  const minutes = bed.date === previous ? 24 * 60 - bedMin + wakeMin : wakeMin - bedMin;
  return { bedTime: bed.startTime, wakeTime: wake.startTime, sleepMinutes: minutes > 0 && minutes < 18 * 60 ? minutes : undefined };
}

export function buildDailyMetrics(sources: InsightSources, start: string, end: string): DailyMetric[] {
  const days: DailyMetric[] = [];
  for (let date = start; date <= end; date = addDays(date, 1)) {
    const activities = sources.activities.filter((item) => item.date === date);
    const checkin = sources.checkins.find((item) => item.date === date);
    const workouts = sources.workouts.filter((item) => item.date === date);
    const tasks = sources.tasks.filter((item) => item.scheduledDate === date && !item.parentTaskId);
    const habits = sources.habits.filter((habit) => !habit.isArchived && isHabitScheduled(habit, date));
    const categoryMinutes: Record<string, number> = {};
    const people = new Set<string>();
    const places = new Set<string>();
    const moods: number[] = [];

    for (const activity of activities) {
      const category = activity.category ?? "기타";
      const startMin = toMinutes(activity.startTime);
      const endMin = toMinutes(activity.endTime);
      if (startMin !== undefined && endMin !== undefined && endMin > startMin) categoryMinutes[category] = (categoryMinutes[category] ?? 0) + (endMin - startMin);
      parseCompanions(activity.companions).forEach((name) => people.add(name));
      if (activity.placeName) places.add(activity.placeName);
      if (activity.mood) moods.push(activity.mood);
    }
    for (const task of tasks) parseCompanions(task.companions).forEach((name) => people.add(name));

    days.push({
      date,
      weekday: new Date(`${date}T00:00:00`).getDay(),
      ...deriveSleep(sources, date),
      mood: checkin?.mood,
      energy: checkin?.energy,
      stress: checkin?.stress,
      focus: checkin?.focus,
      sleepQuality: checkin?.sleepQuality,
      activityMood: moods.length ? round(moods.reduce((a, b) => a + b, 0) / moods.length, 1) : undefined,
      activityCount: activities.length,
      categoryMinutes,
      spend: sources.expenses.filter((item) => item.date === date).reduce((sum, item) => sum + item.amount, 0),
      income: sources.incomes.filter((item) => item.date === date).reduce((sum, item) => sum + item.amount, 0),
      workoutMinutes: workouts.reduce((sum, item) => sum + (item.durationSeconds ? Math.round(item.durationSeconds / 60) : item.durationMinutes), 0),
      workoutCount: workouts.length,
      // 안 함으로 둔 일은 계획에서 뺀다(못 한 일이 아니라 하지 않기로 한 일).
      tasksPlanned: tasks.filter((item) => item.status !== "skipped").length,
      tasksDone: tasks.filter((item) => item.status === "done").length,
      habitsScheduled: habits.length,
      habitsDone: habits.filter((habit) => sources.habitLogs.some((log) => log.habitId === habit.id && log.date === date)).length,
      people: [...people],
      places: [...places],
      logCount: sources.dailyLogs.filter((item) => item.date === date).length,
      photoCount: sources.lifePhotos.filter((item) => item.date === date).length,
      weightKg: sources.weights.find((item) => item.date === date)?.weightKg,
      highlight: checkin?.highlight,
      tags: checkin?.tags ?? [],
    });
  }
  return days;
}

export type PeriodSummary = {
  start: string;
  end: string;
  days: number;
  recordedDays: number;
  avgSleepMinutes?: number;
  avgBedTime?: string;
  avgWakeTime?: string;
  avgMood?: number;
  avgEnergy?: number;
  avgStress?: number;
  totalSpend: number;
  totalIncome: number;
  workoutCount: number;
  workoutMinutes: number;
  taskCompletion?: number;
  tasksPlanned: number;
  tasksDone: number;
  habitCompletion?: number;
  topCategories: Array<{ name: string; minutes: number }>;
  topPeople: Array<{ name: string; days: number }>;
  topPlaces: Array<{ name: string; days: number }>;
  bestDay?: { date: string; mood: number; highlight?: string };
  worstDay?: { date: string; mood: number; highlight?: string };
  highlights: Array<{ date: string; text: string }>;
};

export function summarizePeriod(metrics: DailyMetric[]): PeriodSummary {
  const start = metrics[0]?.date ?? "";
  const end = metrics[metrics.length - 1]?.date ?? "";
  const values = <K extends keyof DailyMetric>(key: K) => metrics.map((day) => day[key]).filter((value): value is NonNullable<DailyMetric[K]> => value !== undefined && value !== null) as unknown as number[];
  const categoryTotals = new Map<string, number>();
  const peopleDays = new Map<string, number>();
  const placeDays = new Map<string, number>();
  for (const day of metrics) {
    for (const [name, minutes] of Object.entries(day.categoryMinutes)) categoryTotals.set(name, (categoryTotals.get(name) ?? 0) + minutes);
    day.people.forEach((name) => peopleDays.set(name, (peopleDays.get(name) ?? 0) + 1));
    day.places.forEach((name) => placeDays.set(name, (placeDays.get(name) ?? 0) + 1));
  }
  const moodDays = metrics.filter((day) => day.mood !== undefined).sort((a, b) => (a.mood ?? 0) - (b.mood ?? 0));
  const planned = metrics.reduce((sum, day) => sum + day.tasksPlanned, 0);
  const habitScheduled = metrics.reduce((sum, day) => sum + day.habitsScheduled, 0);
  const top = (map: Map<string, number>, limit = 5) => [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit);

  return {
    start,
    end,
    days: metrics.length,
    recordedDays: metrics.filter((day) => day.activityCount + day.logCount + day.photoCount > 0 || day.mood !== undefined).length,
    avgSleepMinutes: mean(values("sleepMinutes")),
    avgBedTime: meanClock(metrics.map((day) => day.bedTime), true),
    avgWakeTime: meanClock(metrics.map((day) => day.wakeTime), false),
    avgMood: mean(values("mood"), 1),
    avgEnergy: mean(values("energy"), 1),
    avgStress: mean(values("stress"), 1),
    totalSpend: metrics.reduce((sum, day) => sum + day.spend, 0),
    totalIncome: metrics.reduce((sum, day) => sum + day.income, 0),
    workoutCount: metrics.reduce((sum, day) => sum + day.workoutCount, 0),
    workoutMinutes: metrics.reduce((sum, day) => sum + day.workoutMinutes, 0),
    tasksPlanned: planned,
    tasksDone: metrics.reduce((sum, day) => sum + day.tasksDone, 0),
    taskCompletion: planned ? round(metrics.reduce((sum, day) => sum + day.tasksDone, 0) / planned, 2) : undefined,
    habitCompletion: habitScheduled ? round(metrics.reduce((sum, day) => sum + day.habitsDone, 0) / habitScheduled, 2) : undefined,
    topCategories: top(categoryTotals, 6).map(([name, minutes]) => ({ name, minutes })),
    topPeople: top(peopleDays).map(([name, days]) => ({ name, days })),
    topPlaces: top(placeDays).map(([name, days]) => ({ name, days })),
    bestDay: moodDays.length ? { date: moodDays[moodDays.length - 1].date, mood: moodDays[moodDays.length - 1].mood ?? 0, highlight: moodDays[moodDays.length - 1].highlight } : undefined,
    worstDay: moodDays.length > 1 ? { date: moodDays[0].date, mood: moodDays[0].mood ?? 0, highlight: moodDays[0].highlight } : undefined,
    highlights: metrics.filter((day) => day.highlight).map((day) => ({ date: day.date, text: day.highlight ?? "" })),
  };
}

export type Correlation = {
  id: string;
  sentence: string;
  effect: number;
  n: number;
  strength: "strong" | "moderate" | "weak";
};

type Factor = { key: string; label: string; get: (day: DailyMetric) => number | undefined; high: string; low: string };
type Outcome = { key: string; label: string; get: (day: DailyMetric) => number | undefined; unit: string; higherIsBetter: boolean };

const FACTORS: Factor[] = [
  { key: "sleep", label: "수면", get: (day) => (day.sleepMinutes === undefined ? undefined : day.sleepMinutes / 60), high: "7시간 이상 잔 날", low: "덜 잔 날" },
  { key: "workout", label: "운동", get: (day) => (day.workoutCount > 0 ? 1 : 0), high: "운동한 날", low: "운동 안 한 날" },
  { key: "people", label: "만남", get: (day) => (day.people.length > 0 ? 1 : 0), high: "누군가를 만난 날", low: "혼자 보낸 날" },
  { key: "spend", label: "지출", get: (day) => day.spend, high: "지출이 많은 날", low: "지출이 적은 날" },
  { key: "habits", label: "습관", get: (day) => (day.habitsScheduled ? day.habitsDone / day.habitsScheduled : undefined), high: "습관을 대부분 지킨 날", low: "습관을 놓친 날" },
  { key: "late", label: "늦은 취침", get: (day) => { const bed = toMinutes(day.bedTime); return bed === undefined ? undefined : bed < 12 * 60 ? 1 : 0; }, high: "자정 넘어 잔 날", low: "자정 전에 잔 날" },
];

const OUTCOMES: Outcome[] = [
  { key: "mood", label: "기분", get: (day) => day.mood ?? day.activityMood, unit: "점", higherIsBetter: true },
  { key: "energy", label: "에너지", get: (day) => day.energy, unit: "점", higherIsBetter: true },
  { key: "stress", label: "스트레스", get: (day) => day.stress, unit: "점", higherIsBetter: false },
  { key: "focus", label: "집중", get: (day) => day.focus, unit: "점", higherIsBetter: true },
];

/**
 * 요인별로 날을 두 그룹(상/하)으로 나눠 결과 지표 평균 차이를 본다.
 * 표본이 적으면 버리고, 효과 크기(차이/표준편차)로 강도를 매긴다. 인과가 아니라 경향이다.
 */
export function findCorrelations(metrics: DailyMetric[], minPerGroup = 4): Correlation[] {
  const results: Correlation[] = [];
  for (const factor of FACTORS) {
    for (const outcome of OUTCOMES) {
      const pairs = metrics.map((day) => ({ x: factor.get(day), y: outcome.get(day) })).filter((pair): pair is { x: number; y: number } => pair.x !== undefined && pair.y !== undefined);
      if (pairs.length < minPerGroup * 2) continue;
      const threshold = factor.key === "sleep" ? 7 : factor.key === "spend" ? median(pairs.map((pair) => pair.x)) : factor.key === "habits" ? 0.75 : 0.5;
      const high = pairs.filter((pair) => (factor.key === "spend" ? pair.x > threshold : pair.x >= threshold)).map((pair) => pair.y);
      const low = pairs.filter((pair) => (factor.key === "spend" ? pair.x <= threshold : pair.x < threshold)).map((pair) => pair.y);
      if (high.length < minPerGroup || low.length < minPerGroup) continue;
      const diff = (mean(high, 2) ?? 0) - (mean(low, 2) ?? 0);
      const sd = stdev(pairs.map((pair) => pair.y)) || 1;
      const effect = diff / sd;
      if (Math.abs(effect) < 0.3) continue;
      const strength = Math.abs(effect) >= 0.8 ? "strong" : Math.abs(effect) >= 0.5 ? "moderate" : "weak";
      const direction = diff > 0 ? "높았어요" : "낮았어요";
      results.push({
        id: `${factor.key}-${outcome.key}`,
        sentence: `${factor.high}은 ${factor.low}보다 ${outcome.label}이(가) 평균 ${Math.abs(round(diff, 1))}${outcome.unit} ${direction} (${high.length}일 vs ${low.length}일)`,
        effect: round(effect, 2),
        n: pairs.length,
        strength,
      });
    }
  }
  return results.sort((a, b) => Math.abs(b.effect) - Math.abs(a.effect)).slice(0, 8);
}

export function compareSummaries(current: PeriodSummary, previous: PeriodSummary) {
  const delta = (a?: number, b?: number) => (a === undefined || b === undefined ? undefined : round(a - b, 2));
  return {
    sleepMinutes: delta(current.avgSleepMinutes, previous.avgSleepMinutes),
    mood: delta(current.avgMood, previous.avgMood),
    spend: current.totalSpend - previous.totalSpend,
    workoutCount: current.workoutCount - previous.workoutCount,
    taskCompletion: delta(current.taskCompletion, previous.taskCompletion),
  };
}

export function formatMinutes(minutes?: number) {
  if (minutes === undefined) return "-";
  return `${Math.floor(minutes / 60)}h ${String(Math.round(minutes % 60)).padStart(2, "0")}m`;
}

function mean(values: number[], digits = 0) {
  if (values.length === 0) return undefined;
  return round(values.reduce((a, b) => a + b, 0) / values.length, digits);
}

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

function stdev(values: number[]) {
  const avg = values.reduce((a, b) => a + b, 0) / (values.length || 1);
  return Math.sqrt(values.reduce((sum, value) => sum + (value - avg) ** 2, 0) / (values.length || 1));
}

function round(value: number, digits: number) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

/** 시각 평균. 취침은 자정을 넘나들므로 정오 기준으로 펼친 뒤 평균낸다. */
function meanClock(times: Array<string | undefined>, wrapsMidnight: boolean) {
  const minutes = times.map(toMinutes).filter((value): value is number => value !== undefined).map((value) => (wrapsMidnight && value < 12 * 60 ? value + 24 * 60 : value));
  if (minutes.length === 0) return undefined;
  const avg = Math.round(minutes.reduce((a, b) => a + b, 0) / minutes.length) % (24 * 60);
  return `${String(Math.floor(avg / 60)).padStart(2, "0")}:${String(avg % 60).padStart(2, "0")}`;
}
