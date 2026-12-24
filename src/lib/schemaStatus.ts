import { supabase } from "@/lib/supabase";

/**
 * 2026-12 Life OS 확장(supabase/patch.sql)이 적용됐는지 확인한다.
 * 적용 전 DB에서도 기존 화면이 깨지지 않도록 API 계층이 새 컬럼 사용 여부를 이 값으로 정한다.
 */
let schemaPromise: Promise<boolean> | null = null;


/** 테이블 자체가 없을 때만 true. 컬럼 누락은 데이터 유실 위험이 있으므로 오류로 남긴다. */
export function isMissingTableError(error: { code?: string; message?: string } | null | undefined) {
  if (!error) return false;
  return error.code === "42P01" || error.code === "PGRST205";
}

export function hasLifeOsSchema(): Promise<boolean> {
  if (!supabase) return Promise.resolve(false);
  if (!schemaPromise) {
    const client = supabase;
    schemaPromise = (async () => {
      const [checkins, taskColumns] = await Promise.all([
        client.from("daily_checkins").select("id").limit(1),
        client.from("tasks").select("project_id,recurrence").limit(1),
      ]);
      return !checkins.error && !taskColumns.error;
    })().catch(() => false);
  }
  return schemaPromise;
}

export function resetSchemaStatus() {
  schemaPromise = null;
}
