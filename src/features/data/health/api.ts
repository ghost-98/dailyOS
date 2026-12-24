import { getCurrentUserId } from "@/lib/authUser";
import { supabase } from "@/lib/supabase";
import { hasLifeOsSchema } from "@/lib/schemaStatus";
import type { WeightRecord, WorkoutCondition, WorkoutSession, WorkoutType } from "@/types/domain";

type WeightRow = {
  id: string;
  record_date: string;
  weight_kg: number | string;
  measured_fasted: boolean;
  measured_at: string | null;
  muscle_mass_kg: number | string | null;
  body_fat_percent: number | string | null;
  memo: string | null;
};

type WorkoutRow = {
  id: string;
  workout_date: string;
  type: WorkoutType;
  condition: WorkoutCondition;
  start_time: string | null;
  is_all_day: boolean | null;
  duration_minutes: number;
  duration_seconds: number | null;
  distance_km: number | string | null;
  memo: string | null;
  title?: string | null;
  end_time?: string | null;
  rpe?: number | string | null;
  calories?: number | null;
  avg_heart_rate?: number | null;
  template_id?: string | null;
};

type WeightInsert = Omit<WeightRow, "id"> & {
  user_id: string;
};

type WorkoutInsert = Omit<WorkoutRow, "id"> & {
  user_id: string;
};

type WorkoutUpdate = Partial<Omit<WorkoutInsert, "user_id">>;

const weightColumns = "id,record_date,weight_kg,measured_fasted,measured_at,muscle_mass_kg,body_fat_percent,memo";
const workoutColumns = "id,workout_date,type,condition,start_time,is_all_day,duration_minutes,duration_seconds,distance_km,memo";

const workoutExtColumns = ",title,end_time,rpe,calories,avg_heart_rate,template_id";

async function getWorkoutColumns() {
  return (await hasLifeOsSchema()) ? workoutColumns + workoutExtColumns : workoutColumns;
}

async function withWorkoutExt<T extends object>(payload: T, session: WorkoutSession) {
  if (!(await hasLifeOsSchema())) return payload;
  return {
    ...payload,
    title: session.title?.trim() || null,
    end_time: session.isAllDay ? null : session.endTime ?? null,
    rpe: session.rpe ?? null,
    calories: session.calories ?? null,
    avg_heart_rate: session.avgHeartRate ?? null,
    template_id: session.templateId ?? null,
  };
}

function toNumber(value: number | string | null) {
  if (value === null) return undefined;
  return Number(value);
}

function mapWeightRow(row: WeightRow): WeightRecord {
  return {
    id: row.id,
    date: row.record_date,
    weightKg: Number(row.weight_kg),
    measuredFasted: row.measured_fasted,
    measuredAtTime: row.measured_at ?? undefined,
    muscleMassKg: toNumber(row.muscle_mass_kg),
    bodyFatPercent: toNumber(row.body_fat_percent),
    memo: row.memo ?? undefined,
  };
}

function mapWorkoutRow(row: WorkoutRow): WorkoutSession {
  return {
    id: row.id,
    date: row.workout_date,
    type: row.type,
    condition: row.condition,
    startTime: row.start_time?.slice(0, 5) || undefined,
    isAllDay: row.is_all_day ?? true,
    durationMinutes: row.duration_minutes,
    durationSeconds: row.duration_seconds ?? undefined,
    distanceKm: toNumber(row.distance_km),
    memo: row.memo ?? undefined,
    title: row.title ?? undefined,
    endTime: row.end_time?.slice(0, 5) || undefined,
    rpe: row.rpe === undefined ? undefined : toNumber(row.rpe),
    calories: row.calories ?? undefined,
    avgHeartRate: row.avg_heart_rate ?? undefined,
    templateId: row.template_id ?? undefined,
  };
}

function mapWeightInsert(record: WeightRecord, userId: string): WeightInsert {
  return {
    user_id: userId,
    record_date: record.date,
    weight_kg: record.weightKg,
    measured_fasted: record.measuredFasted,
    measured_at: record.measuredAtTime ?? null,
    muscle_mass_kg: record.muscleMassKg ?? null,
    body_fat_percent: record.bodyFatPercent ?? null,
    memo: record.memo ?? null,
  };
}

function mapWorkoutInsert(session: WorkoutSession, userId: string): WorkoutInsert {
  return {
    user_id: userId,
    workout_date: session.date,
    type: session.type,
    condition: session.condition,
    start_time: session.isAllDay ? null : session.startTime ?? null,
    is_all_day: session.isAllDay ?? true,
    duration_minutes: session.durationMinutes,
    duration_seconds: session.durationSeconds ?? session.durationMinutes * 60,
    distance_km: session.distanceKm ?? null,
    memo: session.memo ?? null,
  };
}

function mapWorkoutUpdate(session: WorkoutSession): WorkoutUpdate {
  return {
    workout_date: session.date,
    type: session.type,
    condition: session.condition,
    start_time: session.isAllDay ? null : session.startTime ?? null,
    is_all_day: session.isAllDay ?? true,
    duration_minutes: session.durationMinutes,
    duration_seconds: session.durationSeconds ?? session.durationMinutes * 60,
    distance_km: session.distanceKm ?? null,
    memo: session.memo ?? null,
  };
}

export async function fetchWeightRecordsFromDb() {
  if (!supabase) return null;
  const userId = await getCurrentUserId();
  if (!userId) return null;

  const { data, error } = await supabase
    .from("weight_records")
    .select(weightColumns)
    .eq("user_id", userId)
    .order("record_date", { ascending: false });

  if (error) throw error;
  return (data as WeightRow[]).map(mapWeightRow);
}

export async function createWeightRecordInDb(record: WeightRecord) {
  if (!supabase) return null;
  const userId = await getCurrentUserId();
  if (!userId) return null;

  const { data, error } = await supabase
    .from("weight_records")
    .insert(mapWeightInsert(record, userId))
    .select(weightColumns)
    .single();

  if (error) throw error;
  return mapWeightRow(data as WeightRow);
}

export async function fetchWorkoutSessionsFromDb() {
  if (!supabase) return null;
  const userId = await getCurrentUserId();
  if (!userId) return null;

  const { data, error } = await supabase
    .from("workout_sessions")
    .select(await getWorkoutColumns())
    .eq("user_id", userId)
    .order("workout_date", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) throw error;
  return (data as unknown as WorkoutRow[]).map(mapWorkoutRow);
}

export async function createWorkoutSessionInDb(session: WorkoutSession) {
  if (!supabase) return null;
  const userId = await getCurrentUserId();
  if (!userId) return null;

  const { data, error } = await supabase
    .from("workout_sessions")
    .insert(await withWorkoutExt(mapWorkoutInsert(session, userId), session))
    .select(await getWorkoutColumns())
    .single();

  if (error) throw error;
  return mapWorkoutRow(data as unknown as WorkoutRow);
}

export async function updateWorkoutSessionInDb(session: WorkoutSession) {
  if (!supabase) return null;
  const userId = await getCurrentUserId();
  if (!userId) return null;

  const { data, error } = await supabase
    .from("workout_sessions")
    .update(await withWorkoutExt(mapWorkoutUpdate(session), session))
    .eq("id", session.id)
    .eq("user_id", userId)
    .select(await getWorkoutColumns())
    .single();

  if (error) throw error;
  return mapWorkoutRow(data as unknown as WorkoutRow);
}

export async function deleteWorkoutSessionFromDb(id: string) {
  if (!supabase) return false;
  const userId = await getCurrentUserId();
  if (!userId) return false;
  const { error } = await supabase.from("workout_sessions").delete().eq("id", id).eq("user_id", userId);
  if (error) throw error;
  return true;
}



