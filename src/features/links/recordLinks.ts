/**
 * 기록 간 자동 연결 규칙을 한곳에 모은다.
 *
 * 원칙: 원천 데이터는 하나만 저장하고, 다른 시스템은 그 원천을 "읽어서" 연결한다.
 * - 한 줄 입력의 운동 문장 → 운동 세션 하나로 저장 (운동 탭·하루 타임라인·인사이트가 같은 세션을 읽는다)
 * - 습관 달성 → 직접 체크한 기록 + 이름이 맞는 활동·운동·하루기록에서 자동으로 계산 (별도 복사본을 만들지 않는다)
 * - 운동 기록 → 운동 세션 + 카테고리가 '운동'인 활동. 활동은 그대로 두고 운동 화면·인사이트가 함께 읽는다.
 */
import type { QuickCaptureDraft } from "@/features/capture/parseQuickCapture";
import type { DailyLogRecord, HabitLogRecord, HabitRecord, LifeActivityRecord, WorkoutSession, WorkoutType } from "@/types/domain";

const WORKOUT_TYPE_RULES: Array<{ type: WorkoutType; pattern: RegExp }> = [
  { type: "running", pattern: /(러닝|달리기|조깅|런닝|뛰기)/ },
  { type: "cycling", pattern: /(자전거|사이클|라이딩)/ },
  { type: "swimming", pattern: /(수영)/ },
  { type: "hiking", pattern: /(등산|트레킹|하이킹)/ },
  { type: "stretching", pattern: /(요가|필라테스|스트레칭)/ },
  { type: "weight", pattern: /(헬스|웨이트|벤치|스쿼트|데드|PT)/i },
  { type: "sports", pattern: /(축구|농구|테니스|배드민턴|탁구|클라이밍|골프|풋살|야구|볼링)/ },
  { type: "bodyweight", pattern: /(맨몸|홈트|푸시업|팔굽혀펴기|턱걸이|플랭크)/ },
];

export function detectWorkoutType(text: string): WorkoutType | undefined {
  return WORKOUT_TYPE_RULES.find((rule) => rule.pattern.test(text))?.type;
}

/** 운동 기록으로 함께 읽을 활동인지: 카테고리가 '운동'이거나, 카테고리 없이 제목이 운동 종목이면 운동이다. */
export function isWorkoutActivity(activity: LifeActivityRecord) {
  if (activity.category) return activity.category === "운동";
  return Boolean(detectWorkoutType(activity.title));
}

/** 운동 화면에서 쓰는 한 줄. 활동에서 온 항목은 sourceActivityId로 원본 활동을 가리킨다. */
export type WorkoutLogEntry = WorkoutSession & { sourceActivityId?: string };

function minutesBetween(start?: string, end?: string) {
  if (!start || !end) return 0;
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  const diff = eh * 60 + em - (sh * 60 + sm);
  return diff > 0 ? diff : diff < 0 ? diff + 24 * 60 : 0;
}

export function activityToWorkoutEntry(activity: LifeActivityRecord): WorkoutLogEntry {
  const minutes = minutesBetween(activity.startTime, activity.endTime);
  const type = detectWorkoutType(`${activity.title} ${activity.memo ?? ""}`) ?? "etc";
  return {
    id: `activity:${activity.id}`,
    sourceActivityId: activity.id,
    date: activity.date,
    type,
    condition: activity.mood ? (activity.mood >= 4 ? "good" : activity.mood <= 2 ? "low" : "normal") : "normal",
    startTime: activity.startTime,
    endTime: activity.endTime,
    isAllDay: activity.isAllDay,
    durationMinutes: minutes,
    title: activity.title && activity.title !== activity.category ? activity.title : undefined,
    memo: activity.memo,
  };
}

/** 운동 세션과 운동 활동을 한 목록으로, 최근 것부터. 타임라인에는 쓰지 않는다(활동은 이미 타임라인에 있다). */
export function buildWorkoutLog(workouts: WorkoutSession[], activities: LifeActivityRecord[]): WorkoutLogEntry[] {
  return [...workouts, ...activities.filter(isWorkoutActivity).map(activityToWorkoutEntry)]
    .sort((a, b) => b.date.localeCompare(a.date) || (b.startTime ?? "").localeCompare(a.startTime ?? ""));
}

/** 한 줄 입력이 실제로 어느 시스템에 저장될지. 저장 전 미리보기와 저장 로직이 같은 판단을 쓴다. */
export type CaptureRoute = "activity" | "workout" | "task" | "log" | "weight" | "income";

export function routeCapture(draft: QuickCaptureDraft, rawText: string): CaptureRoute {
  if (draft.kind !== "activity") return draft.kind;
  // 돈을 낸 운동(PT 등)은 지출 연결이 필요해 활동으로 남긴다. 그 외 운동 문장은 운동 세션으로.
  if (draft.category === "운동" && !draft.amount && detectWorkoutType(rawText)) return "workout";
  return "activity";
}

/** 저장 후 어디에서 보이는지 사용자에게 알려 줄 문구 */
export function routeDestinations(route: CaptureRoute, draft: QuickCaptureDraft): string[] {
  const places: string[] = [];
  if (route === "workout") places.push("운동", "타임라인");
  if (route === "activity") places.push("타임라인");
  if (route === "activity" && draft.category === "운동") places.push("운동");
  if (route === "task") places.push("계획");
  if (route === "log") places.push("하루 기록");
  if (route === "weight") places.push("체중");
  if (route === "income") places.push("가계부");
  if (route === "activity" && draft.amount) places.push("가계부");
  if (draft.companions.length && (route === "activity" || route === "task")) places.push("사람");
  if (draft.placeName && route === "activity") places.push("장소");
  return places;
}

export function buildWorkoutFromDraft(draft: QuickCaptureDraft, rawText: string, id: string): WorkoutSession {
  const type = detectWorkoutType(rawText) ?? "etc";
  const minutes = draft.durationMinutes ?? (draft.startTime && draft.endTime ? diffMinutes(draft.startTime, draft.endTime) : undefined) ?? 30;
  return {
    id,
    date: draft.date,
    type,
    condition: draft.mood ? (draft.mood >= 4 ? "good" : draft.mood <= 2 ? "low" : "normal") : "normal",
    startTime: draft.startTime,
    endTime: draft.endTime,
    isAllDay: !draft.startTime,
    durationMinutes: minutes,
    durationSeconds: minutes * 60,
    distanceKm: draft.distanceKm,
    title: draft.title && draft.title !== draft.category ? draft.title : undefined,
    memo: draft.companions.length ? `함께: ${draft.companions.join(", ")}` : undefined,
  };
}

function diffMinutes(start: string, end: string) {
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  const diff = eh * 60 + em - (sh * 60 + sm);
  return diff > 0 ? diff : undefined;
}

/* ---------- 습관 자동 달성 ---------- */

export type HabitSources = {
  activities: LifeActivityRecord[];
  dailyLogs: DailyLogRecord[];
  workouts: WorkoutSession[];
};

const GENERIC_EXERCISE = /(운동|헬스|워크아웃)/;
const JOURNAL = /(일기|저널|하루\s?기록|회고)/;

function habitKeyword(habit: HabitRecord) {
  // 이모지·공백·"하기" 같은 꼬리를 떼고 핵심 단어만 비교한다. 예: "📚 독서 30분" → "독서"
  return habit.name.replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\d+\s*(분|시간|회|쪽|페이지|km|키로)/g, " ").replace(/(하기|하자|매일)/g, " ").trim().split(/\s+/)[0] ?? "";
}

/** 습관 하나가 그 날짜의 어떤 기록으로 자동 달성됐는지. 맞는 기록이 없으면 undefined. */
export function findHabitEvidence(habit: HabitRecord, date: string, sources: HabitSources): string | undefined {
  const keyword = habitKeyword(habit);
  if (!keyword) return undefined;
  const workouts = sources.workouts.filter((workout) => workout.date === date);
  if (GENERIC_EXERCISE.test(keyword) && workouts.length) return "운동 기록";
  const workoutType = detectWorkoutType(keyword);
  if (workoutType && workouts.some((workout) => workout.type === workoutType)) return "운동 기록";
  if (JOURNAL.test(keyword) && sources.dailyLogs.some((log) => log.date === date)) return "하루 기록";
  if (keyword.length < 2) return undefined;
  const activity = sources.activities.find((item) => item.date === date && (item.title.includes(keyword) || item.category === keyword || (GENERIC_EXERCISE.test(keyword) && item.category === "운동")));
  return activity ? `활동 "${activity.title}"` : undefined;
}

/**
 * 직접 체크한 로그 + 자동 달성을 합친 목록. 자동분은 id가 "auto:"로 시작하고 memo에 근거를 담는다.
 * 저장하지 않는 계산 결과이므로 원천 기록을 지우면 자동 달성도 함께 사라진다.
 */
export function mergeHabitLogs(habits: HabitRecord[], logs: HabitLogRecord[], sources: HabitSources, dates: string[]): HabitLogRecord[] {
  const manual = new Set(logs.map((log) => `${log.habitId}|${log.date}`));
  const active = habits.filter((habit) => !habit.isArchived);
  if (active.length === 0) return logs;
  // 날짜별로 미리 묶어 두면 기간이 길어도 (습관 수 × 날짜 수) 정도로 끝난다.
  const byDate = new Map<string, HabitSources>();
  const bucket = (date: string) => {
    let entry = byDate.get(date);
    if (!entry) { entry = { activities: [], dailyLogs: [], workouts: [] }; byDate.set(date, entry); }
    return entry;
  };
  const wanted = new Set(dates);
  for (const item of sources.activities) if (wanted.has(item.date)) bucket(item.date).activities.push(item);
  for (const item of sources.dailyLogs) if (wanted.has(item.date)) bucket(item.date).dailyLogs.push(item);
  for (const item of sources.workouts) if (wanted.has(item.date)) bucket(item.date).workouts.push(item);
  const auto: HabitLogRecord[] = [];
  for (const habit of active) {
    for (const date of dates) {
      if (manual.has(`${habit.id}|${date}`)) continue;
      const daySources = byDate.get(date);
      if (!daySources) continue;
      const evidence = findHabitEvidence(habit, date, daySources);
      if (evidence) auto.push({ id: `auto:${habit.id}:${date}`, habitId: habit.id, date, value: 1, memo: evidence });
    }
  }
  return [...logs, ...auto];
}

export function isAutoHabitLog(log: HabitLogRecord | undefined) {
  return Boolean(log?.id.startsWith("auto:"));
}

export function dateRange(end: string, days: number) {
  const result: string[] = [];
  const cursor = new Date(`${end}T00:00:00`);
  for (let index = 0; index < days; index += 1) {
    result.push(`${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}-${String(cursor.getDate()).padStart(2, "0")}`);
    cursor.setDate(cursor.getDate() - 1);
  }
  return result;
}
