import { createUserTable } from "@/features/data/shared/userTable";

export type DailyFocusRecord = { id: string; date: string; taskIds: string[] };

type FocusRow = { id: string; focus_date: string; task_ids: string[] | null };

/** 날짜마다 고른 '오늘의 집중'(할 일 최대 3개). 여러 기기에서 같게 보이도록 DB에 둔다. */
export const dailyFocusTable = createUserTable<DailyFocusRecord, FocusRow>({
  table: "daily_focus",
  columns: "id,focus_date,task_ids",
  order: [{ column: "focus_date", ascending: false }],
  fromRow: (row) => ({ id: row.id, date: row.focus_date, taskIds: row.task_ids ?? [] }),
  toRow: (record) => ({ focus_date: record.date, task_ids: record.taskIds }),
});
