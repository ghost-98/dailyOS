"use client";

import { useEffect, useMemo, useState } from "react";
import { Plus, Repeat, X } from "lucide-react";
import { showErrorToast, showToast } from "@/components/ui/Toast";
import { confirmAction } from "@/lib/actionGuards";
import { formatDateKey } from "@/features/calendar/dateUtils";
import { postRecurringRule, recurringExpenseTable } from "@/features/data/ledger/recurring";
import { findRecurringCandidates, monthOf, nextOccurrence } from "@/features/ledger/recurringExpense";
import { EXPENSE_CATEGORY_LABELS, formatWon } from "@/features/records/format/recordFormatters";
import { MoneyInput } from "@/features/screens/record/components/RecordCreateSheet";
import type { ExpenseCategory, ExpenseRecord, RecurringExpenseRecord } from "@/types/domain";

const DISMISSED_KEY = "dailyos.ledger.dismissedRecurring";
// 매달 나가는 돈에서 흔한 순서(주거·문화 구독·통신은 기타 등)
const CATEGORIES: ExpenseCategory[] = ["housing", "culture", "education", "health", "transport", "food", "shopping", "etc"];

type Draft = { id?: string; title: string; amount: string; category: ExpenseCategory; dayOfMonth: number; startMonth: string; memo: string };

type Props = {
  expenses: ExpenseRecord[];
  onPosted: (records: ExpenseRecord[]) => void;
  /** 바깥(목록의 반복 지출 줄)에서 편집을 열 때 */
  editRequest?: { ruleId: string; at: number; expense?: ExpenseRecord };
  onRulesChange?: (rules: RecurringExpenseRecord[]) => void;
  /** 한 달 회차만 지운다(그 달은 안 냈을 때). 규칙은 그대로 둔다. */
  onDeleteExpense?: (id: string) => Promise<void>;
};

/**
 * 반복 지출: 월세·구독·통신비처럼 매달 같은 날 나가는 돈.
 * 한 번 적어 두면 결제일마다 가계부에 자동으로 들어간다. 기록에서 반복으로 보이는 것은 등록을 제안한다.
 */
export function RecurringExpensesCard({ editRequest, expenses, onDeleteExpense, onPosted, onRulesChange }: Props) {
  const today = formatDateKey(new Date());
  const [rules, setRules] = useState<RecurringExpenseRecord[]>(() => recurringExpenseTable.peek() ?? []);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [focusedExpense, setFocusedExpense] = useState<ExpenseRecord>();
  const [isSaving, setIsSaving] = useState(false);
  const [dismissed, setDismissed] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    void recurringExpenseTable.list().then(setRules).catch((error) => console.error("Failed to load recurring expenses", error));
    try { setDismissed(new Set(JSON.parse(window.localStorage.getItem(DISMISSED_KEY) ?? "[]") as string[])); } catch { /* 저장된 값이 깨졌으면 무시 */ }
  }, []);
  useEffect(() => { onRulesChange?.(rules); }, [onRulesChange, rules]);
  useEffect(() => {
    if (!editRequest) return;
    const rule = rules.find((item) => item.id === editRequest.ruleId);
    if (rule) {
      setDraft(toDraft(rule));
      setFocusedExpense(editRequest.expense);
    }
  }, [editRequest, rules]);

  const active = rules.filter((rule) => rule.isActive && (!rule.endMonth || rule.endMonth >= monthOf(today)));
  const ended = rules.filter((rule) => !active.includes(rule));
  const monthlyTotal = active.reduce((sum, rule) => sum + rule.amount, 0);
  const candidates = useMemo(() => findRecurringCandidates(expenses, rules, dismissed), [dismissed, expenses, rules]);

  const dismiss = (key: string) => {
    const next = new Set(dismissed).add(key);
    setDismissed(next);
    window.localStorage.setItem(DISMISSED_KEY, JSON.stringify([...next]));
  };

  const save = async () => {
    if (!draft) return;
    const amount = Number(draft.amount);
    if (!draft.title.trim() || !amount) return;
    setIsSaving(true);
    try {
      const existing = draft.id ? rules.find((rule) => rule.id === draft.id) : undefined;
      const record: RecurringExpenseRecord = {
        ...(existing ?? { id: "new", isActive: true }),
        title: draft.title.trim(),
        amount,
        category: draft.category,
        dayOfMonth: draft.dayOfMonth,
        startMonth: draft.startMonth,
        memo: draft.memo.trim() || undefined,
      };
      const saved = existing ? await recurringExpenseTable.update(record) : await recurringExpenseTable.create(record);
      if (!saved) return;
      const posted = await postRecurringRule(saved, today);
      setRules((current) => existing ? current.map((rule) => (rule.id === posted.rule.id ? posted.rule : rule)) : [...current, posted.rule]);
      onPosted(posted.created);
      showToast(posted.created.length ? `반복 지출을 저장하고 ${posted.created.length}건을 가계부에 넣었어요.` : "반복 지출을 저장했어요. 결제일에 가계부에 들어가요.");
      setDraft(null);
    } catch (error) {
      showErrorToast(error, "반복 지출을 저장하지 못했어요. DB 갱신(supabase/patch.sql)이 필요할 수 있어요.");
    } finally {
      setIsSaving(false);
    }
  };

  const stop = async (rule: RecurringExpenseRecord) => {
    if (!confirmAction(`"${rule.title}"을(를) 이번 달까지만 기록할까요? 이미 들어간 지출은 그대로 남아요.`)) return;
    try {
      const saved = await recurringExpenseTable.update({ ...rule, endMonth: monthOf(today) });
      if (saved) setRules((current) => current.map((item) => (item.id === saved.id ? saved : item)));
      setDraft(null);
    } catch (error) {
      showErrorToast(error);
    }
  };

  const removeOccurrence = async (expense: ExpenseRecord) => {
    if (!onDeleteExpense || !confirmAction(`${Number(expense.date.slice(5, 7))}월 "${expense.title}" 지출만 지울까요? 반복 규칙은 그대로예요.`)) return;
    try {
      await onDeleteExpense(expense.id);
      setFocusedExpense(undefined);
      setDraft(null);
      showToast("이 달 지출을 지웠어요.");
    } catch (error) {
      showErrorToast(error);
    }
  };

  const remove = async (rule: RecurringExpenseRecord) => {
    if (!confirmAction(`"${rule.title}" 반복 규칙을 지울까요? 이미 들어간 지출은 가계부에 그대로 남아요.`)) return;
    try {
      await recurringExpenseTable.remove(rule.id);
      setRules((current) => current.filter((item) => item.id !== rule.id));
      setDraft(null);
    } catch (error) {
      showErrorToast(error);
    }
  };

  const empty = rules.length === 0 && candidates.length === 0 && !draft;

  return (
    <section className="os-card recurring-card" aria-label="반복 지출">
      <div className="os-card__head">
        <strong><Repeat aria-hidden size={15} /> 반복 지출</strong>
        {monthlyTotal ? <span className="os-muted">매달 {formatWon(monthlyTotal)}</span> : null}
        {!draft ? <button className="os-text-btn" onClick={() => setDraft(emptyDraft(today))} type="button"><Plus aria-hidden size={14} /> 추가</button> : null}
      </div>

      {empty ? <p className="os-muted">월세·구독·통신비처럼 매달 나가는 돈을 적어 두면 결제일마다 자동으로 기록돼요.</p> : null}

      {candidates.length > 0 && !draft ? (
        <ul className="recurring-suggest" aria-label="반복 지출 제안">
          {candidates.map((item) => (
            <li key={item.key}>
              <span><b>{item.title}</b> {formatWon(item.amount)} <small>{item.months}달째 기록됨</small></span>
              <span className="recurring-suggest__actions">
                <button className="os-btn os-btn--ghost" onClick={() => setDraft({ title: item.title, amount: String(item.amount), category: item.category, dayOfMonth: item.dayOfMonth, startMonth: nextMonthKey(today, item.dayOfMonth), memo: "" })} type="button">매달로 등록</button>
                <button aria-label={`${item.title} 제안 숨기기`} className="os-icon-btn" onClick={() => dismiss(item.key)} type="button"><X aria-hidden size={14} /></button>
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      {draft ? (
        <div className="recurring-form">
          <div className="os-form-grid">
            <label className="os-field"><span>이름</span><input autoFocus onChange={(event) => setDraft({ ...draft, title: event.target.value })} placeholder="예: 월세, 넷플릭스, 휴대폰 요금" value={draft.title} /></label>
            <label className="os-field"><span>금액</span><MoneyInput onChange={(amount) => setDraft({ ...draft, amount })} value={draft.amount} /></label>
            <label className="os-field"><span>결제일</span>
              <select onChange={(event) => setDraft({ ...draft, dayOfMonth: Number(event.target.value) })} value={draft.dayOfMonth}>
                {Array.from({ length: 31 }, (_, index) => index + 1).map((day) => <option key={day} value={day}>매달 {day}일{day >= 29 ? " (없으면 말일)" : ""}</option>)}
              </select>
            </label>
            <label className="os-field"><span>언제부터</span><input onChange={(event) => setDraft({ ...draft, startMonth: event.target.value || draft.startMonth })} type="month" value={draft.startMonth} /></label>
          </div>
          <div className="os-field"><span>분류</span>
            <div className="os-chip-row" role="radiogroup" aria-label="지출 분류">
              {CATEGORIES.map((category) => <button aria-checked={draft.category === category} className={draft.category === category ? "os-chip os-chip--active" : "os-chip"} key={category} onClick={() => setDraft({ ...draft, category })} role="radio" type="button">{EXPENSE_CATEGORY_LABELS[category]}</button>)}
            </div>
          </div>
          <p className="os-muted">{startHint(draft, today)}</p>
          <div className="recurring-form__actions">
            {draft.id ? (() => {
              const rule = rules.find((item) => item.id === draft.id);
              return rule ? <>
                {focusedExpense && onDeleteExpense ? <button className="os-btn os-btn--ghost os-btn--danger" onClick={() => void removeOccurrence(focusedExpense)} type="button">{Number(focusedExpense.date.slice(5, 7))}월 지출만 지우기</button> : null}
                {rule.isActive && !rule.endMonth ? <button className="os-btn os-btn--ghost" onClick={() => void stop(rule)} type="button">이번 달까지만</button> : null}
                <button className="os-btn os-btn--ghost os-btn--danger" onClick={() => void remove(rule)} type="button">규칙 지우기</button>
              </> : null;
            })() : null}
            <span className="os-spacer" />
            <button className="os-btn os-btn--ghost" onClick={() => { setDraft(null); setFocusedExpense(undefined); }} type="button">취소</button>
            <button className="os-btn os-btn--primary" disabled={isSaving || !draft.title.trim() || !Number(draft.amount)} onClick={() => void save()} type="button">{isSaving ? "저장 중" : "저장"}</button>
          </div>
        </div>
      ) : null}

      {!draft && rules.length > 0 ? (
        <ul className="os-list">
          {[...active, ...ended].map((rule) => {
            const next = nextOccurrence(rule, today);
            const isEnded = !active.includes(rule);
            return (
              <li key={rule.id}>
                <button className={isEnded ? "os-row recurring-row recurring-row--ended" : "os-row recurring-row"} onClick={() => { setDraft(toDraft(rule)); setFocusedExpense(undefined); }} type="button">
                  <span className="os-row__main">
                    <strong>{rule.title}</strong>
                    <small>매달 {rule.dayOfMonth}일 · {EXPENSE_CATEGORY_LABELS[rule.category]}{isEnded ? ` · ${rule.endMonth?.replace("-", "년 ")}월에 끝남` : next ? ` · 다음 ${Number(next.slice(5, 7))}/${Number(next.slice(8))}` : ""}</small>
                  </span>
                  <b className="ledger-amount ledger-amount--expense">−{formatWon(rule.amount)}</b>
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}

function emptyDraft(today: string): Draft {
  return { title: "", amount: "", category: "housing", dayOfMonth: Number(today.slice(8, 10)), startMonth: monthOf(today), memo: "" };
}

function toDraft(rule: RecurringExpenseRecord): Draft {
  return { id: rule.id, title: rule.title, amount: String(rule.amount), category: rule.category, dayOfMonth: rule.dayOfMonth, startMonth: rule.startMonth, memo: rule.memo ?? "" };
}

/** 제안에서 등록할 때는 이미 기록된 이번 달 회차와 겹치지 않게 다음 결제일부터 시작한다. */
function nextMonthKey(today: string, dayOfMonth: number) {
  const date = new Date(`${today}T00:00:00`);
  if (date.getDate() >= dayOfMonth) date.setMonth(date.getMonth() + 1, 1);
  return formatDateKey(date).slice(0, 7);
}

function startHint(draft: Draft, today: string) {
  if (draft.id) return "바꾼 금액·이름은 앞으로 들어갈 지출부터 적용돼요.";
  const firstDate = `${draft.startMonth}-${String(draft.dayOfMonth).padStart(2, "0")}`;
  if (draft.startMonth < monthOf(today)) return "시작 달부터 지난달까지의 지출도 한 번에 채워 넣어요.";
  if (draft.startMonth === monthOf(today) && firstDate <= today) return "이번 달 결제일이 지났으니 저장하면 이번 달 지출이 바로 들어가요.";
  return `${Number(draft.startMonth.slice(5))}월 ${draft.dayOfMonth}일부터 자동으로 기록돼요.`;
}
