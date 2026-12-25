import { createUserTable } from "@/features/data/shared/userTable";
import type { GoalMetric, GoalRecord } from "@/types/domain";

type GoalRow = { id: string; metric: GoalMetric; period: GoalRecord["period"]; target: number | string; is_active: boolean };

/** goals 테이블이 아직 없는 DB에서는 빈 목록을 돌려준다(patch.sql 적용 전에도 화면이 동작). */
export const goalTable = createUserTable<GoalRecord, GoalRow>({
  table: "goals",
  columns: "id,metric,period,target,is_active",
  order: [{ column: "created_at", ascending: true }],
  fromRow: (row) => ({ id: row.id, metric: row.metric, period: row.period, target: Number(row.target), isActive: row.is_active }),
  toRow: (record) => ({ metric: record.metric, period: record.period, target: record.target, is_active: record.isActive }),
});

/** 지표마다 목표는 하나. 같은 지표를 다시 저장하면 덮어쓴다. */
export const saveGoal = (record: GoalRecord) => goalTable.upsert(record, "user_id,metric");
