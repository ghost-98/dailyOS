import { getCurrentUserId } from "@/lib/authUser";
import { supabase } from "@/lib/supabase";
import { createUserTable, toNum, toStr } from "@/features/data/shared/userTable";
import type { ExerciseMeasure, ExerciseRecord, WorkoutSetRecord, WorkoutTemplateItem, WorkoutTemplateRecord, WorkoutType } from "@/types/domain";

type SetRow = {
  id: string;
  session_id: string;
  exercise_name: string;
  set_order: number;
  weight_kg: number | string | null;
  reps: number | null;
  duration_seconds: number | null;
  distance_km: number | string | null;
  rpe: number | string | null;
  is_warmup: boolean;
  created_at: string;
};

export const workoutSetTable = createUserTable<WorkoutSetRecord, SetRow>({
  table: "workout_sets",
  columns: "id,session_id,exercise_name,set_order,weight_kg,reps,duration_seconds,distance_km,rpe,is_warmup,created_at",
  order: [{ column: "created_at", ascending: true }, { column: "set_order", ascending: true }],
  fromRow: (row) => ({
    id: row.id,
    sessionId: row.session_id,
    exerciseName: row.exercise_name,
    setOrder: row.set_order,
    weightKg: toNum(row.weight_kg),
    reps: toNum(row.reps),
    durationSeconds: toNum(row.duration_seconds),
    distanceKm: toNum(row.distance_km),
    rpe: toNum(row.rpe),
    isWarmup: row.is_warmup,
    createdAt: row.created_at,
  }),
  toRow: (record) => ({
    session_id: record.sessionId,
    exercise_name: record.exerciseName.trim(),
    set_order: record.setOrder,
    weight_kg: record.weightKg ?? null,
    reps: record.reps ?? null,
    duration_seconds: record.durationSeconds ?? null,
    distance_km: record.distanceKm ?? null,
    rpe: record.rpe ?? null,
    is_warmup: record.isWarmup,
  }),
});

/** 세션의 세트를 통째로 교체한다(편집 화면 저장 시). */
export async function replaceSessionSets(sessionId: string, sets: WorkoutSetRecord[]) {
  if (!supabase) return [];
  const userId = await getCurrentUserId();
  if (!userId) return [];
  const { error: deleteError } = await supabase.from("workout_sets").delete().eq("session_id", sessionId).eq("user_id", userId);
  workoutSetTable.invalidate();
  if (deleteError) throw deleteError;
  if (sets.length === 0) return [];
  const rows = sets.map((set, index) => ({
    user_id: userId,
    session_id: sessionId,
    exercise_name: set.exerciseName.trim(),
    set_order: index + 1,
    weight_kg: set.weightKg ?? null,
    reps: set.reps ?? null,
    duration_seconds: set.durationSeconds ?? null,
    distance_km: set.distanceKm ?? null,
    rpe: set.rpe ?? null,
    is_warmup: set.isWarmup,
  }));
  const { error } = await supabase.from("workout_sets").insert(rows);
  workoutSetTable.invalidate();
  if (error) throw error;
  return workoutSetTable.list({ session_id: sessionId });
}

type TemplateRow = { id: string; name: string; workout_type: WorkoutType; items: WorkoutTemplateItem[] | null; memo: string | null };

export const workoutTemplateTable = createUserTable<WorkoutTemplateRecord, TemplateRow>({
  table: "workout_templates",
  columns: "id,name,workout_type,items,memo",
  order: [{ column: "updated_at", ascending: false }],
  fromRow: (row) => ({ id: row.id, name: row.name, workoutType: row.workout_type, items: Array.isArray(row.items) ? row.items : [], memo: toStr(row.memo) }),
  toRow: (record) => ({ name: record.name.trim(), workout_type: record.workoutType, items: record.items, memo: record.memo?.trim() || null }),
});

type ExerciseRow = { id: string; name: string; muscle_group: string | null; measure: ExerciseMeasure; memo: string | null };

export const exerciseTable = createUserTable<ExerciseRecord, ExerciseRow>({
  table: "exercises",
  columns: "id,name,muscle_group,measure,memo",
  order: [{ column: "name", ascending: true }],
  fromRow: (row) => ({ id: row.id, name: row.name, muscleGroup: toStr(row.muscle_group), measure: row.measure, memo: toStr(row.memo) }),
  toRow: (record) => ({ name: record.name.trim(), muscle_group: record.muscleGroup?.trim() || null, measure: record.measure, memo: record.memo?.trim() || null }),
});
