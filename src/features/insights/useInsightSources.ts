"use client";

import { useEffect, useMemo, useState } from "react";
import { habitLogTable, habitTable } from "@/features/data/planning/api";
import { workoutSetTable } from "@/features/data/workouts/api";
import { useCheckins } from "@/features/checkin/useCheckins";
import { useRecordsDataState } from "@/features/records/state/useRecordsDataState";
import type { ToolContext } from "@/features/insights/aiClient";
import { buildWorkoutLog, dateRange, mergeHabitLogs } from "@/features/links/recordLinks";
import { formatDateKey } from "@/features/calendar/dateUtils";
import type { HabitLogRecord, HabitRecord, WorkoutSetRecord } from "@/types/domain";

/** 인사이트·AI가 읽는 전체 원천 데이터 묶음 */
export function useInsightSources() {
  const { data, isLoading } = useRecordsDataState();
  const { checkins, isLoading: isCheckinLoading } = useCheckins();
  const [habits, setHabits] = useState<HabitRecord[]>(() => habitTable.peek() ?? []);
  const [habitLogs, setHabitLogs] = useState<HabitLogRecord[]>(() => habitLogTable.peek() ?? []);
  const [workoutSets, setWorkoutSets] = useState<WorkoutSetRecord[]>(() => workoutSetTable.peek() ?? []);

  useEffect(() => {
    let alive = true;
    Promise.all([habitTable.list(), habitLogTable.list(), workoutSetTable.list()])
      .then(([nextHabits, nextLogs, nextSets]) => {
        if (!alive) return;
        setHabits(nextHabits);
        setHabitLogs(nextLogs);
        setWorkoutSets(nextSets);
      })
      .catch((error) => console.error("Failed to load insight extras", error));
    return () => { alive = false; };
  }, []);

  // 습관 달성은 계획 탭과 같은 규칙(직접 체크 + 기록으로 자동 달성)으로 계산해 화면 간 숫자를 맞춘다.
  const effectiveHabitLogs = useMemo(
    () => mergeHabitLogs(habits, habitLogs, { activities: data.activities, dailyLogs: data.dailyLogs, workouts: data.workouts }, dateRange(formatDateKey(new Date()), 400)),
    [data.activities, data.dailyLogs, data.workouts, habitLogs, habits],
  );
  // 운동은 세션 + '운동' 카테고리 활동을 함께 센다(운동 화면과 같은 기준).
  const workoutLog = useMemo(() => buildWorkoutLog(data.workouts, data.activities), [data.activities, data.workouts]);
  const context = useMemo<ToolContext>(() => ({ ...data, workouts: workoutLog, checkins, habits, habitLogs: effectiveHabitLogs, workoutSets }), [checkins, data, effectiveHabitLogs, habits, workoutLog, workoutSets]);
  return { context, isLoading: isLoading || isCheckinLoading };
}
