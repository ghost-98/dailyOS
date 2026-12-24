import type { WorkoutSession, WorkoutSetRecord } from "@/types/domain";

/** Epley 추정 1RM. 12회 초과는 신뢰도가 낮아 제외한다. */
export function estimateOneRepMax(weightKg?: number, reps?: number) {
  if (!weightKg || !reps || reps <= 0 || reps > 12) return undefined;
  return reps === 1 ? weightKg : Math.round(weightKg * (1 + reps / 30) * 10) / 10;
}

export function setVolume(set: WorkoutSetRecord) {
  if (set.isWarmup) return 0;
  return (set.weightKg ?? 0) * (set.reps ?? 0);
}

export function sessionVolume(sets: WorkoutSetRecord[]) {
  return sets.reduce((sum, set) => sum + setVolume(set), 0);
}

export function sessionDurationMinutes(session: WorkoutSession) {
  return session.durationSeconds ? Math.round(session.durationSeconds / 60) : session.durationMinutes;
}

/** 분/km 페이스 문자열 */
export function formatPace(session: WorkoutSession) {
  if (!session.distanceKm) return undefined;
  const seconds = (session.durationSeconds ?? session.durationMinutes * 60) / session.distanceKm;
  if (!Number.isFinite(seconds) || seconds <= 0) return undefined;
  return `${Math.floor(seconds / 60)}'${String(Math.round(seconds % 60)).padStart(2, "0")}"/km`;
}

export type ExerciseHistoryPoint = {
  date: string;
  sessionId: string;
  bestOneRepMax?: number;
  topWeight?: number;
  volume: number;
  totalReps: number;
};

/** 종목별 세션 단위 기록. 오래된 순. */
export function buildExerciseHistory(exerciseName: string, sets: WorkoutSetRecord[], sessions: WorkoutSession[]) {
  const dateById = new Map(sessions.map((session) => [session.id, session.date]));
  const bySession = new Map<string, WorkoutSetRecord[]>();
  for (const set of sets) {
    if (set.exerciseName !== exerciseName || set.isWarmup) continue;
    bySession.set(set.sessionId, [...(bySession.get(set.sessionId) ?? []), set]);
  }
  const points: ExerciseHistoryPoint[] = [];
  for (const [sessionId, group] of bySession) {
    const date = dateById.get(sessionId);
    if (!date) continue;
    const oneRms = group.map((set) => estimateOneRepMax(set.weightKg, set.reps)).filter((value): value is number => value !== undefined);
    const weights = group.map((set) => set.weightKg ?? 0);
    points.push({
      date,
      sessionId,
      bestOneRepMax: oneRms.length ? Math.max(...oneRms) : undefined,
      topWeight: weights.length ? Math.max(...weights) : undefined,
      volume: sessionVolume(group),
      totalReps: group.reduce((sum, set) => sum + (set.reps ?? 0), 0),
    });
  }
  return points.sort((a, b) => a.date.localeCompare(b.date));
}

/** 직전 세션 대비 개인 최고 기록(추정 1RM) 갱신 여부 */
export function findPersonalRecords(sessionId: string, sets: WorkoutSetRecord[], sessions: WorkoutSession[]) {
  const names = [...new Set(sets.filter((set) => set.sessionId === sessionId).map((set) => set.exerciseName))];
  return names.filter((name) => {
    const history = buildExerciseHistory(name, sets, sessions);
    const index = history.findIndex((point) => point.sessionId === sessionId);
    if (index <= 0) return false;
    const current = history[index].bestOneRepMax ?? 0;
    const previousBest = Math.max(...history.slice(0, index).map((point) => point.bestOneRepMax ?? 0));
    return current > 0 && current > previousBest;
  });
}

export function getWeekStart(dateKey: string) {
  const date = new Date(`${dateKey}T00:00:00`);
  const day = (date.getDay() + 6) % 7; // 월요일 시작
  date.setDate(date.getDate() - day);
  return toKey(date);
}

export function toKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function addDays(dateKey: string, offset: number) {
  const date = new Date(`${dateKey}T00:00:00`);
  date.setDate(date.getDate() + offset);
  return toKey(date);
}
