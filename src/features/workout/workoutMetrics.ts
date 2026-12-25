import type { WorkoutSession, WorkoutSetRecord } from "@/types/domain";

/** Epley 추정 1RM. 12회 초과는 신뢰도가 낮아 제외한다. */
export function estimateOneRepMax(weightKg?: number, reps?: number) {
  if (!weightKg || !reps || reps <= 0 || reps > 12) return undefined;
  return reps === 1 ? weightKg : Math.round(weightKg * (1 + reps / 30) * 10) / 10;
}

function setVolume(set: WorkoutSetRecord) {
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

type ExerciseHistoryPoint = {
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


/** 종목 이름 비교용 키. 띄어쓰기·대소문자 차이("벤치 프레스"/"벤치프레스")는 같은 종목으로 본다. */
export function exerciseKey(name: string) {
  return name.trim().toLowerCase().replace(/\s+/g, "");
}

export type ExercisePerformance = { sessionId: string; date: string; sets: WorkoutSetRecord[] };

/** 종목별 최근 기록(최신 세션부터 최대 3개). 지난 무게 채우기와 안내에 쓴다. */
export function buildRecentPerformances(sessions: WorkoutSession[], sets: WorkoutSetRecord[]) {
  const order = [...sessions].sort((a, b) => b.date.localeCompare(a.date) || (b.startTime ?? "").localeCompare(a.startTime ?? ""));
  const bySession = new Map<string, WorkoutSetRecord[]>();
  for (const set of sets) bySession.set(set.sessionId, [...(bySession.get(set.sessionId) ?? []), set]);
  const map = new Map<string, ExercisePerformance[]>();
  for (const session of order) {
    const grouped = new Map<string, WorkoutSetRecord[]>();
    for (const set of bySession.get(session.id) ?? []) {
      const key = exerciseKey(set.exerciseName);
      if (key) grouped.set(key, [...(grouped.get(key) ?? []), set]);
    }
    for (const [key, group] of grouped) {
      const list = map.get(key) ?? [];
      if (list.length < 3) list.push({ sessionId: session.id, date: session.date, sets: [...group].sort((a, b) => a.setOrder - b.setOrder) });
      map.set(key, list);
    }
  }
  return map;
}

/** 지금 편집 중인 세션을 뺀 가장 최근 기록 */
export function lastPerformance(recent: Map<string, ExercisePerformance[]>, name: string, excludeSessionId?: string) {
  return recent.get(exerciseKey(name))?.find((item) => item.sessionId !== excludeSessionId);
}

/** "60kg × 8 · 3세트"처럼 지난 기록을 한 줄로. 같은 세트가 반복되면 묶는다. */
export function describePerformance(sets: WorkoutSetRecord[], withWeight = true) {
  const working = sets.filter((set) => !set.isWarmup);
  const source = working.length ? working : sets;
  const parts: string[] = [];
  let index = 0;
  while (index < source.length) {
    const set = source[index];
    let count = 1;
    while (index + count < source.length && source[index + count].weightKg === set.weightKg && source[index + count].reps === set.reps) count += 1;
    const body = withWeight && set.weightKg ? `${set.weightKg}kg × ${set.reps ?? "-"}` : `${set.reps ?? "-"}회`;
    parts.push(count > 1 ? `${body} ×${count}` : body);
    index += count;
  }
  return parts.join(" · ");
}

/** 루틴 항목을 지난 기록으로 채운다. 기록이 없으면 루틴에 적어 둔 값을 쓴다. */
export function seedSetsFromHistory(
  item: { exerciseName: string; sets: number; reps?: number; weightKg?: number },
  previous: ExercisePerformance | undefined,
) {
  const working = previous?.sets.filter((set) => !set.isWarmup) ?? [];
  const count = Math.max(item.sets, 1);
  return Array.from({ length: count }, (_, index) => {
    const source = working[Math.min(index, working.length - 1)];
    return { reps: source?.reps ?? item.reps, weightKg: source?.weightKg ?? item.weightKg };
  });
}
