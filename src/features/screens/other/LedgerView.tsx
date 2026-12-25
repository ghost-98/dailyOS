"use client";

import { useCallback, useMemo, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, CalendarRange, ChevronLeft, ChevronRight, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { Metric } from "@/components/ui/Metric";
import { PeriodFilterSheet } from "@/components/shared/date/PeriodFilterSheet";
import { SkeletonRows } from "@/components/ui/Skeleton";
import { showErrorToast, showToast } from "@/components/ui/Toast";
import { guessExpenseCategory } from "@/features/ledger/expenseCategory";
import { formatDateKey, formatShortDate } from "@/features/calendar/dateUtils";
import { EXPENSE_CATEGORY_LABELS, INCOME_CATEGORY_LABELS, formatWon, formatWonCompact, getLinkedTargetTypeLabel } from "@/features/records/format/recordFormatters";
import { createDayRecordHref } from "@/features/records/navigation/recordDeepLink";
import { useRecordsDataState } from "@/features/records/state/useRecordsDataState";
import { findRuleForExpense } from "@/features/data/ledger/recurring";
import { RecurringExpensesCard } from "@/features/ledger/RecurringExpensesCard";
import type { ExpenseRecord, RecurringExpenseRecord } from "@/types/domain";

type Filter = "all" | "expense" | "income";
type Entry = { amount: number; category: string; date: string; id: string; recurringRuleId?: string; source?: string; title: string; type: "income" | "expense" };

/**
 * 가계부 렌즈: 활동·할 일·이벤트에 붙은 지출과 수입을 한 달 단위로 모아 본다.
 * 다른 렌즈(운동)와 같은 모양 — 요약 카드 → 거르기 → 날짜별 목록.
 */
export function LedgerView() {
  const router = useRouter();
  const { data, isLoading, mutations } = useRecordsDataState();
  const [isRecategorizing, setIsRecategorizing] = useState(false);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const today = formatDateKey(new Date());
  const [period, setPeriod] = useState(() => monthRange(today.slice(0, 7)));
  const [isPeriodOpen, setIsPeriodOpen] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [rules, setRules] = useState<RecurringExpenseRecord[]>([]);
  const [editRequest, setEditRequest] = useState<{ ruleId: string; at: number; expense?: ExpenseRecord }>();
  const handleRulesChange = useCallback((next: RecurringExpenseRecord[]) => setRules(next), []);

  const entries = useMemo<Entry[]>(() => [
    ...data.incomes.map((item) => ({ amount: item.amount, category: INCOME_CATEGORY_LABELS[item.category] ?? "기타", date: item.date, id: `income-${item.id}`, title: item.title, type: "income" as const })),
    ...data.expenses.map((item) => ({ amount: item.amount, category: EXPENSE_CATEGORY_LABELS[item.category] ?? "기타", date: item.date, id: `expense-${item.id}`, recurringRuleId: findRuleForExpense(item, rules)?.id, source: getLinkedTargetTypeLabel(item.targetType), title: item.title, type: "expense" as const })),
  ].filter((item) => item.date >= period.start && item.date <= period.end).sort((a, b) => b.date.localeCompare(a.date)), [data.expenses, data.incomes, period.end, period.start, rules]);

  const income = entries.filter((item) => item.type === "income").reduce((sum, item) => sum + item.amount, 0);
  const expense = entries.filter((item) => item.type === "expense").reduce((sum, item) => sum + item.amount, 0);
  const byCategory = useMemo(() => {
    const totals = new Map<string, number>();
    for (const item of entries) if (item.type === "expense") totals.set(item.category, (totals.get(item.category) ?? 0) + item.amount);
    return [...totals.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  }, [entries]);
  const visible = filter === "all" ? entries : entries.filter((item) => item.type === filter);
  const groups = useMemo(() => {
    const result: Array<{ date: string; items: Entry[] }> = [];
    for (const item of visible) {
      const last = result[result.length - 1];
      if (last?.date === item.date) last.items.push(item);
      else result.push({ date: item.date, items: [item] });
    }
    return result;
  }, [visible]);

  // 분류 정리: 미분류(기타) 지출 중 제목·활동으로 분류를 짐작할 수 있는 것. 사용자가 누를 때만 적용한다.
  const suggestions = useMemo(() => {
    const activities = new Map(data.activities.map((activity) => [activity.id, activity]));
    return data.expenses.flatMap((expense) => {
      if (expense.category !== "etc") return [];
      const activity = expense.targetType === "activity" ? activities.get(expense.targetId) : undefined;
      const category = guessExpenseCategory({ activityCategory: activity?.category, food: activity?.food, placeName: activity?.placeName, title: expense.title });
      return category === "etc" ? [] : [{ category, id: expense.id, title: expense.title, date: expense.date }];
    });
  }, [data.activities, data.expenses]);
  const suggestionPreview = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of suggestions) counts.set(EXPENSE_CATEGORY_LABELS[item.category], (counts.get(EXPENSE_CATEGORY_LABELS[item.category]) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([name, count]) => `${name} ${count}`).join(" · ");
  }, [suggestions]);
  const applySuggestions = async () => {
    setIsRecategorizing(true);
    try {
      await mutations.recategorizeExpenses(suggestions.map(({ category, id }) => ({ category, id })));
      showToast(`${suggestions.length}건의 분류를 정리했어요.`);
    } catch (error) {
      showErrorToast(error, "분류를 정리하지 못했어요.");
    } finally {
      setIsRecategorizing(false);
    }
  };

  const monthKey = period.isMonth ? period.start.slice(0, 7) : null;
  const stepMonth = (offset: number) => {
    const base = new Date(`${(monthKey ?? today.slice(0, 7))}-01T00:00:00`);
    base.setMonth(base.getMonth() + offset);
    setPeriod(monthRange(formatDateKey(base).slice(0, 7)));
  };
  const periodLabel = monthKey
    ? `${Number(monthKey.slice(0, 4)) === Number(today.slice(0, 4)) ? "" : `${monthKey.slice(0, 4)}년 `}${Number(monthKey.slice(5))}월`
    : `${period.start.slice(5).replace("-", "/")} – ${period.end.slice(5).replace("-", "/")}`;
  const maxCategory = byCategory[0]?.[1] ?? 1;

  return (
    <div className="os-page ledger-lens">
      <section className="os-card" aria-label="가계부 요약">
        <div className="os-card__head">
          <div className="os-stepper">
            <button aria-label="이전 달" className="os-icon-btn" onClick={() => stepMonth(-1)} type="button"><ChevronLeft aria-hidden size={16} /></button>
            <strong>{periodLabel}</strong>
            <button aria-label="다음 달" className="os-icon-btn" disabled={monthKey !== null && monthKey >= today.slice(0, 7)} onClick={() => stepMonth(1)} type="button"><ChevronRight aria-hidden size={16} /></button>
          </div>
          <button aria-label="기간 직접 고르기" className="os-icon-btn" onClick={() => setIsPeriodOpen(true)} title="기간 직접 고르기" type="button"><CalendarRange aria-hidden size={16} /></button>
        </div>
        {isLoading && entries.length === 0 ? <SkeletonRows count={2} /> : (
          <>
            <div className="os-metrics">
              <Metric label="지출" value={formatWonCompact(expense)} />
              <Metric label="수입" value={formatWonCompact(income)} />
              <Metric label="남은 돈" tone={income - expense >= 0 ? "up" : "down"} value={formatWonCompact(income - expense)} />
            </div>
            {byCategory.length > 1 ? (
              <ul className="rank-list" aria-label="지출 분류">
                {byCategory.map(([name, amount]) => (
                  <li key={name}>
                    <span className="rank-list__name">{name}</span>
                    <span className="rank-list__bar"><span style={{ width: `${(amount / maxCategory) * 100}%` }} /></span>
                    <span className="rank-list__value">{formatWon(amount)}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </>
        )}
      </section>

      {suggestions.length > 0 ? (
        <section className="os-card ledger-suggest" aria-label="분류 정리">
          <Sparkles aria-hidden className="ledger-suggest__icon" size={18} />
          <div className="ledger-suggest__body">
            <strong>“기타” 지출 {suggestions.length}건을 분류할 수 있어요</strong>
            <span>{suggestionPreview}</span>
            <button className="os-text-btn ledger-suggest__toggle" onClick={() => setIsPreviewOpen((value) => !value)} type="button">{isPreviewOpen ? "접기" : "어떻게 나뉘는지 보기"}</button>
          </div>
          {isPreviewOpen ? (
            <ul className="ledger-suggest__list">
              {suggestions.slice(0, 60).map((item) => <li key={item.id}><span>{item.title}</span><b>{EXPENSE_CATEGORY_LABELS[item.category]}</b></li>)}
              {suggestions.length > 60 ? <li className="os-muted">외 {suggestions.length - 60}건</li> : null}
            </ul>
          ) : null}
          <button className="os-btn os-btn--primary" disabled={isRecategorizing} onClick={() => void applySuggestions()} type="button">{isRecategorizing ? "정리 중" : "정리"}</button>
        </section>
      ) : null}

      <RecurringExpensesCard editRequest={editRequest} expenses={data.expenses} onDeleteExpense={mutations.deleteExpense} onPosted={mutations.addExpenses} onRulesChange={handleRulesChange} />

      <div className="os-chip-row" role="radiogroup" aria-label="내역 거르기">
        {([["all", "전체"], ["expense", "지출"], ["income", "수입"]] as const).map(([key, label]) => (
          <button aria-checked={filter === key} className={filter === key ? "os-chip os-chip--active" : "os-chip"} key={key} onClick={() => setFilter(key)} role="radio" type="button">{label}</button>
        ))}
      </div>

      {!isLoading && groups.length === 0 ? (
        <div className="os-card"><div className="plan-empty"><strong>{periodLabel} 내역이 없어요</strong><span>활동이나 할 일에 금액을 적거나 반복 지출을 등록하면 여기에 모여요.</span></div></div>
      ) : null}

      {groups.map((group) => {
        const dayExpense = group.items.filter((item) => item.type === "expense").reduce((sum, item) => sum + item.amount, 0);
        return (
          <section className="workout-month" key={group.date}>
            <div className="workout-month__head">
              <strong>{formatShortDate(group.date, today)}</strong>
              {dayExpense ? <span className="os-muted">지출 {formatWon(dayExpense)}</span> : null}
            </div>
            <ul className="os-list">
              {group.items.map((item) => (
                <li key={item.id}>
                  <button
                    className="os-row"
                    onClick={() => {
                      // 반복 지출 회차는 원본 기록이 없으니 규칙 편집을 연다.
                      if (item.recurringRuleId) {
                        setEditRequest({ ruleId: item.recurringRuleId, at: Date.now(), expense: data.expenses.find((expense) => `expense-${expense.id}` === item.id) });
                        window.scrollTo({ top: 0, behavior: "smooth" });
                        return;
                      }
                      router.push(createDayRecordHref(item.date, item.id));
                    }}
                    type="button"
                  >
                    <span className={`ledger-icon ledger-icon--${item.type}`}>{item.type === "income" ? <ArrowDownLeft aria-hidden size={15} /> : <ArrowUpRight aria-hidden size={15} />}</span>
                    <span className="os-row__main">
                      <strong>{item.title}</strong>
                      <small>{item.recurringRuleId ? `${item.category} · 반복` : item.category === "기타" && item.source ? item.source : item.category}</small>
                    </span>
                    <b className={`ledger-amount ledger-amount--${item.type}`}>{item.type === "income" ? "+" : "−"}{formatWon(item.amount)}</b>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      <PeriodFilterSheet
        endDate={period.end}
        isOpen={isPeriodOpen}
        onClose={() => setIsPeriodOpen(false)}
        onEndDateChange={(end) => setPeriod((current) => ({ ...current, end: end || current.end, isMonth: false }))}
        onReset={() => setPeriod(monthRange(today.slice(0, 7)))}
        onStartDateChange={(start) => setPeriod((current) => ({ ...current, start: start || current.start, isMonth: false }))}
        startDate={period.start}
      />
    </div>
  );
}

function monthRange(monthKey: string) {
  const [year, month] = monthKey.split("-").map(Number);
  return { start: `${monthKey}-01`, end: formatDateKey(new Date(year, month, 0)), isMonth: true };
}
