import { guessExpenseCategory } from "@/features/ledger/expenseCategory";
import { getCurrentUserId } from "@/lib/authUser";
import { supabase } from "@/lib/supabase";
import type { ExpenseCategory, ExpenseRecord, IncomeCategory, IncomeRecord } from "@/types/domain";

type ExpenseRow = {
  id: string;
  expense_date: string;
  title: string;
  amount: number | string;
  category: ExpenseCategory;
  memo: string | null;
  target_type: ExpenseRecord["targetType"];
  target_id: string;
};

type ExpenseInsert = Omit<ExpenseRow, "id"> & {
  user_id: string;
};

type ExpenseUpdate = Partial<Omit<ExpenseInsert, "user_id">>;

type IncomeRow = {
  id: string;
  income_date: string;
  title: string;
  amount: number | string;
  category: IncomeCategory;
  memo: string | null;
};

type IncomeInsert = Omit<IncomeRow, "id"> & {
  user_id: string;
};

type IncomeUpdate = Partial<Omit<IncomeInsert, "user_id">>;

const expenseColumns = "id,expense_date,title,amount,category,memo,target_type,target_id";
const incomeColumns = "id,income_date,title,amount,category,memo";

function mapExpenseRow(row: ExpenseRow): ExpenseRecord {
  return {
    id: row.id,
    date: row.expense_date,
    title: row.title,
    amount: Number(row.amount),
    category: row.category,
    memo: row.memo ?? undefined,
    targetType: row.target_type,
    targetId: row.target_id,
  };
}

function mapExpenseInsert(record: ExpenseRecord, userId: string): ExpenseInsert {
  return {
    user_id: userId,
    expense_date: record.date,
    title: record.title.trim(),
    amount: record.amount,
    category: record.category,
    memo: record.memo?.trim() || null,
    target_type: record.targetType,
    target_id: record.targetId,
  };
}

function mapExpenseUpdate(record: ExpenseRecord): ExpenseUpdate {
  return {
    expense_date: record.date,
    title: record.title.trim(),
    amount: record.amount,
    category: record.category,
    memo: record.memo?.trim() || null,
    target_type: record.targetType,
    target_id: record.targetId,
  };
}

function mapIncomeRow(row: IncomeRow): IncomeRecord {
  return {
    amount: Number(row.amount),
    category: row.category,
    date: row.income_date,
    id: row.id,
    memo: row.memo ?? undefined,
    title: row.title,
  };
}

function mapIncomeInsert(record: IncomeRecord, userId: string): IncomeInsert {
  return {
    amount: record.amount,
    category: record.category,
    income_date: record.date,
    memo: record.memo?.trim() || null,
    title: record.title.trim(),
    user_id: userId,
  };
}

function mapIncomeUpdate(record: IncomeRecord): IncomeUpdate {
  return {
    amount: record.amount,
    category: record.category,
    income_date: record.date,
    memo: record.memo?.trim() || null,
    title: record.title.trim(),
  };
}

export async function fetchExpenseRecordsFromDb() {
  if (!supabase) return null;
  const userId = await getCurrentUserId();
  if (!userId) return null;

  const { data, error } = await supabase
    .from("expense_records")
    .select(expenseColumns)
    .eq("user_id", userId)
    .order("expense_date", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) throw error;
  return (data as ExpenseRow[]).map(mapExpenseRow);
}

export async function fetchIncomeRecordsFromDb() {
  if (!supabase) return null;
  const userId = await getCurrentUserId();
  if (!userId) return null;

  const { data, error } = await supabase
    .from("income_records")
    .select(incomeColumns)
    .eq("user_id", userId)
    .order("income_date", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) throw error;
  return (data as IncomeRow[]).map(mapIncomeRow);
}

export async function createIncomeRecordInDb(record: IncomeRecord) {
  if (!supabase) return null;
  const userId = await getCurrentUserId();
  if (!userId) return null;

  const { data, error } = await supabase
    .from("income_records")
    .insert(mapIncomeInsert(record, userId))
    .select(incomeColumns)
    .single();

  if (error) throw error;
  return mapIncomeRow(data as IncomeRow);
}

export async function updateIncomeRecordInDb(record: IncomeRecord) {
  if (!supabase) return null;
  const userId = await getCurrentUserId();
  if (!userId) return null;

  const { data, error } = await supabase
    .from("income_records")
    .update(mapIncomeUpdate(record))
    .eq("id", record.id)
    .eq("user_id", userId)
    .select(incomeColumns)
    .single();

  if (error) throw error;
  return mapIncomeRow(data as IncomeRow);
}

export async function deleteIncomeRecordFromDb(id: string) {
  if (!supabase) return false;
  const userId = await getCurrentUserId();
  if (!userId) return false;

  const { error } = await supabase.from("income_records").delete().eq("id", id).eq("user_id", userId);
  if (error) throw error;
  return true;
}

export async function deleteExpenseRecordFromDb(id: string) {
  if (!supabase) return false;
  const userId = await getCurrentUserId();
  if (!userId) return false;
  const { error } = await supabase.from("expense_records").delete().eq("id", id).eq("user_id", userId);
  if (error) throw error;
  return true;
}

export async function syncLinkedExpenseRecordInDb({
  activityCategory,
  amount,
  date,
  food,
  memo,
  placeName,
  targetId,
  targetType,
  title,
}: {
  /** 분류 추정 단서 (활동 카테고리·음식·장소) */
  activityCategory?: string;
  food?: string;
  placeName?: string;
  amount?: number;
  date: string;
  memo?: string;
  targetId: string;
  targetType: NonNullable<ExpenseRecord["targetType"]>;
  title: string;
}) {
  if (!supabase) return null;
  const userId = await getCurrentUserId();
  if (!userId) return null;

  const { data: existing, error: fetchError } = await supabase
    .from("expense_records")
    .select(expenseColumns)
    .eq("user_id", userId)
    .eq("target_type", targetType)
    .eq("target_id", targetId)
    .maybeSingle();

  if (fetchError) throw fetchError;

  if (!amount || amount <= 0) {
    if (!existing) return null;
    const { error } = await supabase.from("expense_records").delete().eq("id", (existing as ExpenseRow).id).eq("user_id", userId);
    if (error) throw error;
    return null;
  }

  const record: ExpenseRecord = {
    id: (existing as ExpenseRow | null)?.id ?? `expense-${Date.now()}`,
    amount,
    // 사용자가 이미 고른 분류는 그대로 두고, 미분류(etc)일 때만 추정해서 채운다.
    category: (existing as ExpenseRow | null)?.category && (existing as ExpenseRow).category !== "etc"
      ? (existing as ExpenseRow).category
      : guessExpenseCategory({ activityCategory, food, placeName, title }),
    date,
    memo,
    targetId,
    targetType,
    title,
  };

  if (existing) {
    const { data, error } = await supabase
      .from("expense_records")
      .update(mapExpenseUpdate(record))
      .eq("id", (existing as ExpenseRow).id)
      .eq("user_id", userId)
      .select(expenseColumns)
      .single();

    if (error) throw error;
    return mapExpenseRow(data as ExpenseRow);
  }

  const { data, error } = await supabase
    .from("expense_records")
    .insert(mapExpenseInsert(record, userId))
    .select(expenseColumns)
    .single();

  if (error) throw error;
  return mapExpenseRow(data as ExpenseRow);
}

export async function deleteLinkedExpenseRecordInDb(targetType: NonNullable<ExpenseRecord["targetType"]>, targetId: string) {
  if (!supabase) return false;
  const userId = await getCurrentUserId();
  if (!userId) return false;

  const { error } = await supabase.from("expense_records").delete().eq("user_id", userId).eq("target_type", targetType).eq("target_id", targetId);
  if (error) throw error;
  return true;
}

/** 지출 분류만 바꾼다. 금액·날짜·연결은 건드리지 않는다. */
export async function updateExpenseCategoriesInDb(updates: Array<{ id: string; category: ExpenseCategory }>) {
  if (!supabase || updates.length === 0) return 0;
  const userId = await getCurrentUserId();
  if (!userId) return 0;
  const client = supabase;
  const byCategory = new Map<ExpenseCategory, string[]>();
  for (const update of updates) byCategory.set(update.category, [...(byCategory.get(update.category) ?? []), update.id]);
  for (const [category, ids] of byCategory) {
    const { error } = await client.from("expense_records").update({ category }).eq("user_id", userId).in("id", ids);
    if (error) throw error;
  }
  return updates.length;
}

/**
 * 반복 지출 규칙이 만든 지출을 넣는다. 같은 달 지출이 이미 있으면(다른 기기에서 먼저 넣음) 건너뛴다.
 * 돌려주는 값: 새로 넣었으면 기록, 이미 있었으면 "exists".
 */
export async function insertRecurringExpenseInDb(record: ExpenseRecord): Promise<ExpenseRecord | "exists" | null> {
  if (!supabase) return null;
  const userId = await getCurrentUserId();
  if (!userId) return null;
  const { data, error } = await supabase.from("expense_records").insert(mapExpenseInsert(record, userId)).select(expenseColumns).single();
  if (error) {
    if (error.code === "23505") return "exists";
    throw error;
  }
  return mapExpenseRow(data as ExpenseRow);
}
