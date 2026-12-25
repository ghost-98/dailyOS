import { insertRecurringExpenseInDb } from "@/features/data/ledger/api";
import { createUserTable, toStr } from "@/features/data/shared/userTable";
import { dueOccurrences, occurrenceTargetId } from "@/features/ledger/recurringExpense";
import type { ExpenseCategory, ExpenseRecord, RecurringExpenseRecord } from "@/types/domain";

type RecurringRow = {
  id: string;
  title: string;
  amount: number | string;
  category: ExpenseCategory;
  day_of_month: number;
  start_month: string;
  end_month: string | null;
  last_posted_month: string | null;
  memo: string | null;
  is_active: boolean;
};

export const recurringExpenseTable = createUserTable<RecurringExpenseRecord, RecurringRow>({
  table: "recurring_expenses",
  columns: "id,title,amount,category,day_of_month,start_month,end_month,last_posted_month,memo,is_active",
  order: [{ column: "day_of_month", ascending: true }, { column: "created_at", ascending: true }],
  fromRow: (row) => ({
    id: row.id,
    title: row.title,
    amount: Number(row.amount),
    category: row.category,
    dayOfMonth: row.day_of_month,
    startMonth: row.start_month,
    endMonth: toStr(row.end_month),
    lastPostedMonth: toStr(row.last_posted_month),
    memo: toStr(row.memo),
    isActive: row.is_active,
  }),
  toRow: (record) => ({
    title: record.title.trim(),
    amount: record.amount,
    category: record.category,
    day_of_month: record.dayOfMonth,
    start_month: record.startMonth,
    end_month: record.endMonth || null,
    last_posted_month: record.lastPostedMonth || null,
    memo: record.memo?.trim() || null,
    is_active: record.isActive,
  }),
});

/** 한 규칙의 밀린 회차를 지출로 넣고, 마지막으로 기록한 달을 갱신한다. */
export async function postRecurringRule(rule: RecurringExpenseRecord, today: string) {
  const due = dueOccurrences(rule, today);
  const created: ExpenseRecord[] = [];
  if (due.length === 0) return { created, rule };
  for (const occurrence of due) {
    const result = await insertRecurringExpenseInDb({
      id: "new",
      amount: rule.amount,
      category: rule.category,
      date: occurrence.date,
      memo: rule.memo,
      targetId: occurrenceTargetId(rule.id, occurrence.month),
      targetType: "recurring",
      title: rule.title,
    });
    if (result && result !== "exists") created.push(result);
  }
  const saved = await recurringExpenseTable.update({ ...rule, lastPostedMonth: due[due.length - 1].month });
  return { created, rule: saved ?? rule };
}

let postingPromise: Promise<ExpenseRecord[]> | null = null;

/**
 * 결제일이 지난 반복 지출을 가계부에 채운다. 기록을 불러올 때 함께 돈다.
 * 테이블이 아직 없거나(패치 전) 실패해도 다른 기록 불러오기를 막지 않는다.
 */
export function postDueRecurringExpenses(today: string): Promise<ExpenseRecord[]> {
  if (!postingPromise) {
    postingPromise = (async () => {
      const created: ExpenseRecord[] = [];
      try {
        for (const rule of await recurringExpenseTable.list()) created.push(...(await postRecurringRule(rule, today)).created);
      } catch (error) {
        console.error("Failed to post recurring expenses", error);
      } finally {
        setTimeout(() => { postingPromise = null; }, 60_000);
      }
      return created;
    })();
  }
  return postingPromise;
}

/** 반복 지출이 만든 지출이면 그 규칙을 찾는다(대상 id는 규칙과 달로 정해진다). */
export function findRuleForExpense(expense: ExpenseRecord, rules: RecurringExpenseRecord[]) {
  if (expense.targetType !== "recurring") return undefined;
  const month = expense.date.slice(0, 7);
  return rules.find((rule) => occurrenceTargetId(rule.id, month) === expense.targetId);
}
