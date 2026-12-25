export type EventType = "todo" | "event" | "health" | "weight" | "expense" | "income";

/** skipped: 하지 않기로 한 일. 지우지 않고 기록으로 남긴다. */
export type TaskStatus = "todo" | "inProgress" | "done" | "skipped";

export type TaskPriority = "high" | "normal" | "low";

export type PlanPlace = {
  name: string;
  providerName?: string;
  savedPlaceId?: string;
  savedPlaceKey?: string;
  address: string;
  latitude: number;
  longitude: number;
  providerPlaceId?: string;
  phone?: string;
  category?: string;
  url?: string;
};

export type TaskItem = {
  id: string;
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
  scheduledDate: string;
  dueDate?: string;
  startTime?: string;
  endTime?: string;
  isAllDay?: boolean;
  completedAt?: string;
  deferredCount: number;
  memo?: string;
  expenseAmount?: number;
  companions?: string;
  place?: PlanPlace;
  projectId?: string;
  parentTaskId?: string;
  recurrence?: TaskRecurrence;
  recurrenceDays?: number[];
  recurrenceUntil?: string;
  estimateMinutes?: number;
  tags?: string[];
};

export type TaskRecurrence = "daily" | "weekdays" | "weekly" | "monthly";

export type ProjectStatus = "active" | "paused" | "done" | "archived";

export type ProjectRecord = {
  id: string;
  name: string;
  area?: string;
  color?: string;
  status: ProjectStatus;
  memo?: string;
  targetDate?: string;
  sortOrder: number;
};

export type HabitRecord = {
  id: string;
  name: string;
  icon?: string;
  color?: string;
  scheduleDays?: number[];
  targetPerWeek: number;
  isArchived: boolean;
  sortOrder: number;
};

export type HabitLogRecord = {
  id: string;
  habitId: string;
  date: string;
  value: number;
  memo?: string;
};

export type DailyCheckinRecord = {
  id: string;
  date: string;
  mood?: number;
  energy?: number;
  stress?: number;
  focus?: number;
  sleepQuality?: number;
  highlight?: string;
  note?: string;
  tags: string[];
};

export type ReviewKind = "week" | "month" | "year" | "custom";

export type ReviewRecord = {
  id: string;
  kind: ReviewKind;
  periodStart: string;
  periodEnd: string;
  title: string;
  content: string;
  aiDraft?: string;
  metrics: Record<string, unknown>;
  updatedAt?: string;
};

/** 목표: 운동 횟수(주), 지출 예산(월), 평균 수면(주), 할 일 완료(주) */
export type GoalMetric = "workouts" | "spend" | "sleep" | "tasks";

export type GoalRecord = {
  id: string;
  metric: GoalMetric;
  period: "week" | "month";
  target: number;
  isActive: boolean;
};

export type ExerciseMeasure = "weight_reps" | "reps" | "time" | "distance";

export type ExerciseRecord = {
  id: string;
  name: string;
  muscleGroup?: string;
  measure: ExerciseMeasure;
  memo?: string;
};

export type WorkoutSetRecord = {
  id: string;
  sessionId: string;
  exerciseName: string;
  setOrder: number;
  weightKg?: number;
  reps?: number;
  durationSeconds?: number;
  distanceKm?: number;
  rpe?: number;
  isWarmup: boolean;
  createdAt?: string;
};

export type WorkoutTemplateItem = {
  exerciseName: string;
  sets: number;
  reps?: number;
  weightKg?: number;
};

export type WorkoutTemplateRecord = {
  id: string;
  name: string;
  workoutType: WorkoutType;
  items: WorkoutTemplateItem[];
  memo?: string;
};

export type WeightRecord = {
  id: string;
  date: string;
  weightKg: number;
  measuredFasted: boolean;
  measuredAtTime?: string;
  muscleMassKg?: number;
  bodyFatPercent?: number;
  memo?: string;
};

export type WorkoutCondition = "good" | "normal" | "low";

export type WorkoutType = "running" | "stretching" | "bodyweight" | "weight" | "cycling" | "swimming" | "hiking" | "sports" | "etc";

export type WorkoutSession = {
  id: string;
  date: string;
  type: WorkoutType;
  condition: WorkoutCondition;
  startTime?: string;
  isAllDay?: boolean;
  durationMinutes: number;
  durationSeconds?: number;
  distanceKm?: number;
  memo?: string;
  title?: string;
  endTime?: string;
  rpe?: number;
  calories?: number;
  avgHeartRate?: number;
  templateId?: string;
};

export type ExpenseCategory = "food" | "transport" | "shopping" | "housing" | "health" | "culture" | "education" | "etc";

export type ExpenseRecord = {
  id: string;
  date: string;
  title: string;
  amount: number;
  category: ExpenseCategory;
  memo?: string;
  /** recurring: 반복 지출 규칙이 그 달에 자동으로 만든 지출 */
  targetType: "todo" | "event" | "activity" | "recurring";
  targetId: string;
};

/** 매달 같은 날 나가는 돈(월세·구독·통신비). 날이 되면 지출이 자동으로 기록된다. */
export type RecurringExpenseRecord = {
  id: string;
  title: string;
  amount: number;
  category: ExpenseCategory;
  /** 1–31. 그 달에 없는 날(31일 등)은 말일로 맞춘다. */
  dayOfMonth: number;
  /** YYYY-MM. 이 달부터 기록한다. */
  startMonth: string;
  /** YYYY-MM. 이 달까지 기록한다(해지). */
  endMonth?: string;
  /** 마지막으로 지출을 만든 달 YYYY-MM. 지운 지출이 다시 생기지 않게 한다. */
  lastPostedMonth?: string;
  memo?: string;
  isActive: boolean;
};

export type IncomeCategory = "salary" | "business" | "investment" | "gift" | "refund" | "side" | "etc";

export type IncomeRecord = {
  id: string;
  date: string;
  title: string;
  amount: number;
  category: IncomeCategory;
  memo?: string;
};

export type LifeActivityRecord = {
  id: string;
  date: string;
  startTime?: string;
  endTime?: string;
  isAllDay?: boolean;
  title: string;
  memo?: string;
  category?: string;
  food?: string;
  expenseAmount?: number;
  companions?: string;
  placeName?: string;
  placeAddress?: string;
  placeLatitude?: number;
  placeLongitude?: number;
  placeProviderName?: string;
  placeProviderId?: string;
  startPlaceName?: string;
  startPlaceAddress?: string;
  startPlaceLatitude?: number;
  startPlaceLongitude?: number;
  startPlaceProviderName?: string;
  startPlaceProviderId?: string;
  endPlaceName?: string;
  endPlaceAddress?: string;
  endPlaceLatitude?: number;
  endPlaceLongitude?: number;
  endPlaceProviderName?: string;
  endPlaceProviderId?: string;
  transportMode?: string;
  sourceId?: string;
  sourceTitle?: string;
  sourceType?: "todo" | "event";
  mood?: number;
  createdAt?: string;
};

export type DailyLogRecord = {
  id: string;
  date: string;
  content: string;
  linkedTargetId?: string;
  linkedTargetTitle?: string;
  linkedTargetType?: "todo" | "event" | "activity";
  createdAt?: string;
};

export type LifePhotoRecord = {
  id: string;
  date: string;
  fileName: string;
  filePath: string;
  fileUrl?: string;
  mimeType?: string;
  sizeBytes?: number;
  width?: number;
  height?: number;
  durationSeconds?: number;
  caption?: string;
  linkedTargetId?: string;
  linkedTargetTitle?: string;
  linkedTargetType?: "todo" | "event" | "activity";
  takenAt?: string;
  latitude?: number;
  longitude?: number;
  createdAt?: string;
};

export type LifeMediaUploadInput = {
  file: File;
  width?: number;
  height?: number;
  durationSeconds?: number;
  takenAt?: string;
  latitude?: number;
  longitude?: number;
};

type PlaceProvider = "naver" | "manual";

export type PlaceRecord = {
  id: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  provider: PlaceProvider;
  providerPlaceId?: string;
  phone?: string;
  category?: string;
  url?: string;
  isFavorite?: boolean;
  memo?: string;
};

export type PersonRecord = {
  id: string;
  name: string;
  memo?: string;
};

