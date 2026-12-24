import { getCurrentUserId } from "@/lib/authUser";
import { supabase } from "@/lib/supabase";
import { isMissingTableError } from "@/lib/schemaStatus";

type Row = Record<string, unknown>;

/** 목록 캐시 유지 시간. 탭을 오갈 때 같은 목록을 다시 받지 않도록 메모리에 둔다. */
const LIST_CACHE_TTL_MS = 30 * 60 * 1000;
const cacheClearers = new Set<() => void>();

/** 로그아웃·가져오기·삭제처럼 데이터가 통째로 바뀌었을 때 모든 목록 캐시를 비운다. */
export function clearUserTableCaches() {
  for (const clear of cacheClearers) clear();
}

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
  // 사용자와 조건별로 목록을 기억한다. 이 테이블에 쓰기가 일어나면 통째로 비운다.
  const cache = new Map<string, { at: number; rows: TRecord[] }>();
  let lastUserId: string | null = null;
  const invalidate = () => cache.clear();
  cacheClearers.add(invalidate);
  const cacheKey = (userId: string, eq?: Record<string, string>) => `${userId}|${JSON.stringify(eq ?? {})}`;

  /** 캐시에 남아 있는 목록을 즉시 돌려준다(화면 첫 그림용). 없으면 undefined. */
  function peek(eq?: Record<string, string>): TRecord[] | undefined {
    if (!lastUserId) return undefined;
    const hit = cache.get(cacheKey(lastUserId, eq));
    return hit && Date.now() - hit.at < LIST_CACHE_TTL_MS ? hit.rows : undefined;
  }

  async function list(eq?: Record<string, string>): Promise<TRecord[]> {
    if (!supabase) return [];
    const userId = await getCurrentUserId();
    if (!userId) return [];
    lastUserId = userId;
    const key = cacheKey(userId, eq);
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < LIST_CACHE_TTL_MS) return hit.rows;
    let query = supabase.from(table).select(columns).eq("user_id", userId);
    for (const item of order) query = query.order(item.column, { ascending: item.ascending });
    for (const [column, value] of Object.entries(eq ?? {})) query = query.eq(column, value);
    const { data, error } = await query;
    if (error) {
      if (isMissingTableError(error)) return [];
      throw error;
    }
    const rows = ((data ?? []) as unknown as TRow[]).map(fromRow);
    cache.set(key, { at: Date.now(), rows });
    return rows;
  }

  async function create(record: TRecord): Promise<TRecord | null> {
    if (!supabase) return null;
    const userId = await getCurrentUserId();
    if (!userId) return null;
    const { data, error } = await supabase.from(table).insert({ ...toRow(record), user_id: userId }).select(columns).single();
    invalidate();
    if (error) throw error;
    return fromRow(data as unknown as TRow);
  }

  async function update(record: TRecord): Promise<TRecord | null> {
    if (!supabase) return null;
    const userId = await getCurrentUserId();
    if (!userId) return null;
    const { data, error } = await supabase.from(table).update(toRow(record)).eq("id", record.id).eq("user_id", userId).select(columns).single();
    invalidate();
    if (error) throw error;
    return fromRow(data as unknown as TRow);
  }

  async function upsert(record: TRecord, onConflict: string): Promise<TRecord | null> {
    if (!supabase) return null;
    const userId = await getCurrentUserId();
    if (!userId) return null;
    const { data, error } = await supabase.from(table).upsert({ ...toRow(record), user_id: userId }, { onConflict }).select(columns).single();
    invalidate();
    if (error) throw error;
    return fromRow(data as unknown as TRow);
  }

  async function remove(id: string): Promise<boolean> {
    if (!supabase) return false;
    const userId = await getCurrentUserId();
    if (!userId) return false;
    const { error } = await supabase.from(table).delete().eq("id", id).eq("user_id", userId);
    invalidate();
    if (error) throw error;
    return true;
  }

  return { create, invalidate, list, peek, remove, update, upsert };
}

export const toNum = (value: unknown) => (value === null || value === undefined || value === "" ? undefined : Number(value));
export const toStr = (value: unknown) => (value === null || value === undefined || value === "" ? undefined : String(value));
export const isTempId = (id: string) => !/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(id);
