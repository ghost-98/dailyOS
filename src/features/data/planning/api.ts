import { createUserTable, toNum, toStr } from "@/features/data/shared/userTable";
import type { HabitLogRecord, HabitRecord, ProjectRecord, ProjectStatus } from "@/types/domain";

type ProjectRow = { id: string; name: string; area: string | null; color: string | null; status: ProjectStatus; memo: string | null; target_date: string | null; sort_order: number };

export const projectTable = createUserTable<ProjectRecord, ProjectRow>({
  table: "projects",
  columns: "id,name,area,color,status,memo,target_date,sort_order",
  order: [{ column: "sort_order", ascending: true }, { column: "created_at", ascending: true }],
  fromRow: (row) => ({ id: row.id, name: row.name, area: toStr(row.area), color: toStr(row.color), status: row.status, memo: toStr(row.memo), targetDate: toStr(row.target_date), sortOrder: row.sort_order ?? 0 }),
  toRow: (record) => ({ name: record.name.trim(), area: record.area?.trim() || null, color: record.color ?? null, status: record.status, memo: record.memo?.trim() || null, target_date: record.targetDate ?? null, sort_order: record.sortOrder }),
});

type HabitRow = { id: string; name: string; icon: string | null; color: string | null; schedule_days: number[] | null; target_per_week: number; is_archived: boolean; sort_order: number };

export const habitTable = createUserTable<HabitRecord, HabitRow>({
  table: "habits",
  columns: "id,name,icon,color,schedule_days,target_per_week,is_archived,sort_order",
  order: [{ column: "sort_order", ascending: true }, { column: "created_at", ascending: true }],
  fromRow: (row) => ({ id: row.id, name: row.name, icon: toStr(row.icon), color: toStr(row.color), scheduleDays: row.schedule_days ?? undefined, targetPerWeek: row.target_per_week, isArchived: row.is_archived, sortOrder: row.sort_order ?? 0 }),
  toRow: (record) => ({ name: record.name.trim(), icon: record.icon ?? null, color: record.color ?? null, schedule_days: record.scheduleDays?.length ? record.scheduleDays : null, target_per_week: record.targetPerWeek, is_archived: record.isArchived, sort_order: record.sortOrder }),
});

type HabitLogRow = { id: string; habit_id: string; log_date: string; value: number | string; memo: string | null };

export const habitLogTable = createUserTable<HabitLogRecord, HabitLogRow>({
  table: "habit_logs",
  columns: "id,habit_id,log_date,value,memo",
  order: [{ column: "log_date", ascending: false }],
  fromRow: (row) => ({ id: row.id, habitId: row.habit_id, date: row.log_date, value: toNum(row.value) ?? 1, memo: toStr(row.memo) }),
  toRow: (record) => ({ habit_id: record.habitId, log_date: record.date, value: record.value, memo: record.memo?.trim() || null }),
});
