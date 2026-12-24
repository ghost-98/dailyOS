import { getCurrentUserId } from "@/lib/authUser";
import { supabase } from "@/lib/supabase";
import { isMissingTableError } from "@/lib/schemaStatus";

type Row = Record<string, unknown>;

/**
 * 사용자 소유 테이블의 공통 CRUD. 새 테이블이 아직 없는 DB에서는 빈 목록을 돌려
 * patch.sql 적용 전에도 기존 화면이 정상 동작하게 한다.
 */
export function createUserTable<TRecord extends { id: string }, TRow extends Row>(options: {
  table: string;
  columns: string;
  fromRow: (row: TRow) => TRecord;
  toRow: (record: TRecord) => Row;
  order?: Array<{ column: string; ascending: boolean }>;
}) {
  const { table, columns, fromRow, toRow, order = [{ column: "created_at", ascending: false }] } = options;

  async function list(eq?: Record<string, string>): Promise<TRecord[]> {
    if (!supabase) return [];
    const userId = await getCurrentUserId();
    if (!userId) return [];
    let query = supabase.from(table).select(columns).eq("user_id", userId);
    for (const item of order) query = query.order(item.column, { ascending: item.ascending });
    for (const [column, value] of Object.entries(eq ?? {})) query = query.eq(column, value);
    const { data, error } = await query;
    if (error) {
      if (isMissingTableError(error)) return [];
      throw error;
    }
    return ((data ?? []) as unknown as TRow[]).map(fromRow);
  }

  async function create(record: TRecord): Promise<TRecord | null> {
    if (!supabase) return null;
    const userId = await getCurrentUserId();
    if (!userId) return null;
    const { data, error } = await supabase.from(table).insert({ ...toRow(record), user_id: userId }).select(columns).single();
    if (error) throw error;
    return fromRow(data as unknown as TRow);
  }

  async function update(record: TRecord): Promise<TRecord | null> {
    if (!supabase) return null;
    const userId = await getCurrentUserId();
    if (!userId) return null;
    const { data, error } = await supabase.from(table).update(toRow(record)).eq("id", record.id).eq("user_id", userId).select(columns).single();
    if (error) throw error;
    return fromRow(data as unknown as TRow);
  }

  async function upsert(record: TRecord, onConflict: string): Promise<TRecord | null> {
    if (!supabase) return null;
    const userId = await getCurrentUserId();
    if (!userId) return null;
    const { data, error } = await supabase.from(table).upsert({ ...toRow(record), user_id: userId }, { onConflict }).select(columns).single();
    if (error) throw error;
    return fromRow(data as unknown as TRow);
  }

  async function remove(id: string): Promise<boolean> {
    if (!supabase) return false;
    const userId = await getCurrentUserId();
    if (!userId) return false;
    const { error } = await supabase.from(table).delete().eq("id", id).eq("user_id", userId);
    if (error) throw error;
    return true;
  }

  return { create, list, remove, update, upsert };
}

export const toNum = (value: unknown) => (value === null || value === undefined || value === "" ? undefined : Number(value));
export const toStr = (value: unknown) => (value === null || value === undefined || value === "" ? undefined : String(value));
export const isTempId = (id: string) => !/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(id);
