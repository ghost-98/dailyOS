import { fetchCalendarEventsFromDb } from "@/features/data/calendar/api";
import type { CalendarEvent } from "@/features/calendar/data";
import { fetchWeightRecordsFromDb, fetchWorkoutSessionsFromDb } from "@/features/data/health/api";
import { fetchExpenseRecordsFromDb, fetchIncomeRecordsFromDb } from "@/features/data/ledger/api";
import { postDueRecurringExpenses } from "@/features/data/ledger/recurring";
import { formatDateKey } from "@/features/calendar/dateUtils";
import { fetchDailyLogsFromDb } from "@/features/data/logs/api";
import { fetchLifeActivitiesFromDb } from "@/features/data/activities/api";
import { fetchLifePhotosFromDb } from "@/features/data/photos/api";
import { fetchTasksFromDb } from "@/features/data/tasks/api";
import { clearUserTableCaches } from "@/features/data/shared/userTable";
import type { DailyLogRecord, ExpenseRecord, IncomeRecord, LifeActivityRecord, LifePhotoRecord, TaskItem, WeightRecord, WorkoutSession } from "@/types/domain";

export type RecordDataSnapshot = {
  activities: LifeActivityRecord[];
  dailyLogs: DailyLogRecord[];
  events: CalendarEvent[];
  expenses: ExpenseRecord[];
  incomes: IncomeRecord[];
  lifePhotos: LifePhotoRecord[];
  tasks: TaskItem[];
  weights: WeightRecord[];
  workouts: WorkoutSession[];
};

export const emptyRecordDataSnapshot: RecordDataSnapshot = {
  activities: [],
  dailyLogs: [],
  events: [],
  expenses: [],
  incomes: [],
  lifePhotos: [],
  tasks: [],
  weights: [],
  workouts: [],
};

let cachedRecordDataSnapshot: RecordDataSnapshot | null = null;
let cachedLifeDataPromise: Promise<RecordDataSnapshot> | null = null;
let recordDataLoadedAt = 0;
const RECORD_DATA_CACHE_TTL_MS = 30 * 60 * 1000;

export async function loadRecordDataSnapshot(): Promise<RecordDataSnapshot> {
  if (cachedRecordDataSnapshot && Date.now() - recordDataLoadedAt < RECORD_DATA_CACHE_TTL_MS) return cachedRecordDataSnapshot;
  if (!cachedLifeDataPromise) {
    cachedLifeDataPromise = (async () => {
      // 반복 지출 채우기는 목록 불러오기와 함께 돌리고, 새로 생긴 지출만 뒤에 합친다.
      const [events, tasks, fetchedExpenses, incomes, activities, dailyLogs, lifePhotos, weights, workouts, postedExpenses] = await Promise.all([
        fetchCalendarEventsFromDb(),
        fetchTasksFromDb(),
        fetchExpenseRecordsFromDb(),
        fetchIncomeRecordsFromDb(),
        fetchLifeActivitiesFromDb(),
        fetchDailyLogsFromDb(),
        fetchLifePhotosFromDb(),
        fetchWeightRecordsFromDb(),
        fetchWorkoutSessionsFromDb(),
        postDueRecurringExpenses(formatDateKey(new Date())),
      ]);
      const knownExpenseIds = new Set((fetchedExpenses ?? []).map((expense) => expense.id));
      const expenses = [...postedExpenses.filter((expense) => !knownExpenseIds.has(expense.id)), ...(fetchedExpenses ?? [])].sort((a, b) => b.date.localeCompare(a.date));

      return {
        activities: activities ?? [],
        dailyLogs: dailyLogs ?? [],
        events: events ?? [],
        expenses,
        incomes: incomes ?? [],
        lifePhotos: lifePhotos ?? [],
        tasks: tasks ?? [],
        weights: weights ?? [],
        workouts: workouts ?? [],
      };
    })();
  }

  cachedRecordDataSnapshot = await cachedLifeDataPromise;
  recordDataLoadedAt = Date.now();
  cachedLifeDataPromise = null;
  return cachedRecordDataSnapshot;
}

/** 아직 유효한 캐시가 있으면 바로 돌려준다. 탭을 옮길 때 빈 화면 없이 그리는 데 쓴다. */
export function getFreshRecordDataSnapshot(): RecordDataSnapshot | null {
  return cachedRecordDataSnapshot && Date.now() - recordDataLoadedAt < RECORD_DATA_CACHE_TTL_MS ? cachedRecordDataSnapshot : null;
}

export function setRecordDataSnapshotCache(nextSnapshot: RecordDataSnapshot) {
  cachedRecordDataSnapshot = nextSnapshot;
}

export function clearRecordDataSnapshotCache() {
  cachedRecordDataSnapshot = null;
  cachedLifeDataPromise = null;
  recordDataLoadedAt = 0;
  clearUserTableCaches();
}
