import { EXPENSE_CATEGORY_LABELS, INCOME_CATEGORY_LABELS } from "@/features/records/format/recordFormatters";
import { requireCurrentUser } from "@/lib/authUser";
import { supabase } from "@/lib/supabase";
import { isMissingTableError } from "@/lib/schemaStatus";

// 가져오기 순서 = 외래 키 의존 순서(부모 → 자식). 삭제는 역순.
const exportTables = [
  { name: "profiles", conflict: "user_id" },
  { name: "projects", conflict: "id" },
  { name: "tasks", conflict: "id" },
  { name: "calendar_events", conflict: "id" },
  { name: "life_activities", conflict: "id" },
  { name: "daily_logs", conflict: "id" },
  { name: "life_photos", conflict: "id" },
  { name: "weight_records", conflict: "id" },
  { name: "workout_sessions", conflict: "id" },
  { name: "expense_records", conflict: "id" },
  { name: "income_records", conflict: "id" },
  { name: "people", conflict: "id" },
  { name: "saved_places", conflict: "id" },
  { name: "place_verifications", conflict: "id" },
  { name: "activity_categories", conflict: "id" },
  { name: "exercises", conflict: "id" },
  { name: "workout_templates", conflict: "id" },
  { name: "workout_sets", conflict: "id" },
  { name: "habits", conflict: "id" },
  { name: "habit_logs", conflict: "id" },
  { name: "daily_checkins", conflict: "id" },
  { name: "reviews", conflict: "id" },
  { name: "goals", conflict: "id" },
  { name: "recurring_expenses", conflict: "id" },
  { name: "daily_focus", conflict: "id" },
] as const;

const deleteTables = [...exportTables].reverse();

type ExportTableName = (typeof exportTables)[number]["name"];

type ExportRow = Record<string, unknown>;

type DailyOSExportPayload = {
  exportedAt: string;
  tables: Partial<Record<ExportTableName, ExportRow[]>>;
  version: 1;
};

export async function exportDailyOSData() {
  if (!supabase) throw new Error("Supabase 환경변수가 설정되지 않았습니다.");
  const user = await requireCurrentUser();
  const tables: DailyOSExportPayload["tables"] = {};

  for (const table of exportTables) {
    const { data, error } = await supabase.from(table.name).select("*").eq("user_id", user.id);
    if (isMissingTableError(error)) continue;
    if (error) throw error;
    tables[table.name] = (data ?? []) as ExportRow[];
  }

  return {
    exportedAt: new Date().toISOString(),
    tables,
    version: 1,
  } satisfies DailyOSExportPayload;
}

export function downloadDailyOSExport(payload: DailyOSExportPayload) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `dailyos-backup-${payload.exportedAt.slice(0, 10)}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export async function importDailyOSData(file: File) {
  if (!supabase) throw new Error("Supabase 환경변수가 설정되지 않았습니다.");
  const user = await requireCurrentUser();
  const payload = JSON.parse(await file.text()) as Partial<DailyOSExportPayload>;
  if (payload.version !== 1 || !payload.tables) throw new Error("dailyOS 백업 파일 형식이 아닙니다.");

  for (const table of exportTables) {
    const rows = payload.tables[table.name];
    if (!rows?.length) continue;

    const scopedRows = rows.map((row) => ({
      ...row,
      email: table.name === "profiles" ? user.email ?? row.email ?? null : row.email,
      user_id: user.id,
    }));
    const { error } = await supabase.from(table.name).upsert(scopedRows, { onConflict: table.conflict });
    if (isMissingTableError(error)) continue;
    if (error) throw error;
  }
}

export async function deleteDailyOSData() {
  if (!supabase) throw new Error("Supabase 환경변수가 설정되지 않았습니다.");
  const user = await requireCurrentUser();
  const { data: photoRows } = await supabase.from("life_photos").select("file_path").eq("user_id", user.id);
  const filePaths = (photoRows ?? []).map((row) => String((row as { file_path: string }).file_path)).filter(Boolean);
  const storagePaths = [...new Set(filePaths)];

  if (storagePaths.length > 0) {
    const { error } = await supabase.storage.from("life-media").remove(storagePaths);
    if (error) throw error;
  }

  for (const table of deleteTables) {
    const { error } = await supabase.from(table.name).delete().eq("user_id", user.id);
    if (isMissingTableError(error)) continue;
    if (error) throw error;
  }
}





/**
 * 엑셀·시트에서 바로 열 수 있는 CSV. 활동·지출·수입·할 일을 날짜순 한 표로 만든다.
 * 백업(복원)용은 JSON이고, 이것은 보기·분석용이다.
 */
export function downloadDailyOSCsv(payload: DailyOSExportPayload) {
  const rows: string[][] = [["날짜", "시간", "종류", "제목", "분류", "금액", "함께한 사람", "장소", "메모"]];
  const pick = (row: ExportRow, key: string) => (row[key] === null || row[key] === undefined ? "" : String(row[key]));
  for (const row of payload.tables.life_activities ?? []) rows.push([pick(row, "activity_date"), [pick(row, "start_time").slice(0, 5), pick(row, "end_time").slice(0, 5)].filter(Boolean).join("-"), "활동", pick(row, "title"), pick(row, "category"), "", pick(row, "companions"), pick(row, "place_name"), pick(row, "memo")]);
  for (const row of payload.tables.expense_records ?? []) rows.push([pick(row, "expense_date"), "", "지출", pick(row, "title"), EXPENSE_CATEGORY_LABELS[pick(row, "category") as keyof typeof EXPENSE_CATEGORY_LABELS] ?? pick(row, "category"), pick(row, "amount"), "", "", pick(row, "memo")]);
  for (const row of payload.tables.income_records ?? []) rows.push([pick(row, "income_date"), "", "수입", pick(row, "title"), INCOME_CATEGORY_LABELS[pick(row, "category") as keyof typeof INCOME_CATEGORY_LABELS] ?? pick(row, "category"), pick(row, "amount"), "", "", pick(row, "memo")]);
  for (const row of payload.tables.tasks ?? []) rows.push([pick(row, "scheduled_date") || pick(row, "due_date"), "", "할 일", pick(row, "title"), ({ todo: "남은 일", inProgress: "진행 중", done: "완료", skipped: "안 함" } as Record<string, string>)[pick(row, "status")] ?? pick(row, "status"), "", "", "", pick(row, "memo")]);
  const [header, ...body] = rows;
  body.sort((a, b) => b[0].localeCompare(a[0]) || a[1].localeCompare(b[1]));
  const escape = (value: string) => (/[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);
  const csv = [header, ...body].map((line) => line.map(escape).join(",")).join("\r\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `dailyos-records-${payload.exportedAt.slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
