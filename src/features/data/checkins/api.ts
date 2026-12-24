import { createUserTable, toNum, toStr } from "@/features/data/shared/userTable";
import type { DailyCheckinRecord } from "@/types/domain";

type CheckinRow = {
  id: string;
  checkin_date: string;
  mood: number | null;
  energy: number | null;
  stress: number | null;
  focus: number | null;
  sleep_quality: number | null;
  highlight: string | null;
  note: string | null;
  tags: string[] | null;
};

export const checkinTable = createUserTable<DailyCheckinRecord, CheckinRow>({
  table: "daily_checkins",
  columns: "id,checkin_date,mood,energy,stress,focus,sleep_quality,highlight,note,tags",
  order: [{ column: "checkin_date", ascending: false }],
  fromRow: (row) => ({
    id: row.id,
    date: row.checkin_date,
    mood: toNum(row.mood),
    energy: toNum(row.energy),
    stress: toNum(row.stress),
    focus: toNum(row.focus),
    sleepQuality: toNum(row.sleep_quality),
    highlight: toStr(row.highlight),
    note: toStr(row.note),
    tags: row.tags ?? [],
  }),
  toRow: (record) => ({
    checkin_date: record.date,
    mood: record.mood ?? null,
    energy: record.energy ?? null,
    stress: record.stress ?? null,
    focus: record.focus ?? null,
    sleep_quality: record.sleepQuality ?? null,
    highlight: record.highlight?.trim() || null,
    note: record.note?.trim() || null,
    tags: record.tags ?? [],
  }),
});

/** 하루 한 건: 같은 날짜면 덮어쓴다. */
export const saveCheckin = (record: DailyCheckinRecord) => checkinTable.upsert(record, "user_id,checkin_date");
