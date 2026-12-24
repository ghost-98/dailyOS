import { createUserTable, toStr } from "@/features/data/shared/userTable";
import type { ReviewKind, ReviewRecord } from "@/types/domain";

type ReviewRow = { id: string; kind: ReviewKind; period_start: string; period_end: string; title: string; content: string; ai_draft: string | null; metrics: Record<string, unknown> | null; updated_at: string };

export const reviewTable = createUserTable<ReviewRecord, ReviewRow>({
  table: "reviews",
  columns: "id,kind,period_start,period_end,title,content,ai_draft,metrics,updated_at",
  order: [{ column: "period_start", ascending: false }],
  fromRow: (row) => ({ id: row.id, kind: row.kind, periodStart: row.period_start, periodEnd: row.period_end, title: row.title, content: row.content, aiDraft: toStr(row.ai_draft), metrics: row.metrics ?? {}, updatedAt: row.updated_at }),
  toRow: (record) => ({ kind: record.kind, period_start: record.periodStart, period_end: record.periodEnd, title: record.title, content: record.content, ai_draft: record.aiDraft ?? null, metrics: record.metrics ?? {} }),
});

export const saveReview = (record: ReviewRecord) => reviewTable.upsert(record, "user_id,kind,period_start");
