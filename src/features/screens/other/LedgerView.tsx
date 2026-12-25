"use client";

import { useMemo, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, CalendarRange, ChevronLeft, ChevronRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { Metric } from "@/components/ui/Metric";
import { PeriodFilterSheet } from "@/components/shared/date/PeriodFilterSheet";
import { SkeletonRows } from "@/components/ui/Skeleton";
import { formatDateKey, formatShortDate } from "@/features/calendar/dateUtils";
import { EXPENSE_CATEGORY_LABELS, INCOME_CATEGORY_LABELS, formatWon, formatWonCompact, getLinkedTargetTypeLabel } from "@/features/records/format/recordFormatters";
import { createDayRecordHref } from "@/features/records/navigation/recordDeepLink";
import { useRecordsDataState } from "@/features/records/state/useRecordsDataState";

type Filter = "all" | "expense" | "income";
type Entry = { amount: number; category: string; date: string; id: string; source?: string; title: string; type: "income" | "expense" };

/**
 * 가계부 렌즈: 활동·할 일·이벤트에 붙은 지출과 수입을 한 달 단위로 모아 본다.
 * 다른 렌즈(운동)와 같은 모양 — 요약 카드 → 거르기 → 날짜별 목록.
 */
export function LedgerView() {
  const router = useRouter();
  const { data, isLoading } = useRecordsDataState();
  const today = formatDateKey(new Date());
  const [period, setPeriod] = useState(() => monthRange(today.slice(0, 7)));
  const [isPeriodOpen, setIsPeriodOpen] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");

  const entries = useMemo<Entry[]>(() => [
    ...data.incomes.map((item) => ({ amount: item.amount, category: INCOME_CATEGORY_LABELS[item.category] ?? "기타", date: item.date, id: `income-${item.id}`, title: item.title, type: "income" as const })),
    ...data.expenses.map((item) => ({ amount: item.amount, category: EXPENSE_CATEGORY_LABELS[item.category] ?? "기타", date: item.date, id: `expense-${item.id}`, source: getLinkedTargetTypeLabel(item.targetType), title: item.title, type: "expense" as const })),
  ].filter((item) => item.date >= period.start && item.date <= period.end).sort((a, b) => b.date.localeCompare(a.date)), [data.expenses, data.incomes, period.end, period.start]);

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

      <div className="os-chip-row" role="radiogroup" aria-label="내역 거르기">
        {([["all", "전체"], ["expense", "지출"], ["income", "수입"]] as const).map(([key, label]) => (
          <button aria-checked={filter === key} className={filter === key ? "os-chip os-chip--active" : "os-chip"} key={key} onClick={() => setFilter(key)} role="radio" type="button">{label}</button>
        ))}
      </div>

      {!isLoading && groups.length === 0 ? (
        <div className="os-card"><div className="plan-empty"><strong>{periodLabel} 내역이 없어요</strong><span>활동이나 할 일에 금액을 적으면 여기에 모여요.</span></div></div>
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
                  <button className="os-row" onClick={() => router.push(createDayRecordHref(item.date, item.id))} type="button">
                    <span className={`ledger-icon ledger-icon--${item.type}`}>{item.type === "income" ? <ArrowDownLeft aria-hidden size={15} /> : <ArrowUpRight aria-hidden size={15} />}</span>
                    <span className="os-row__main">
                      <strong>{item.title}</strong>
                      <small>{item.category === "기타" && item.source ? item.source : item.category}</small>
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
