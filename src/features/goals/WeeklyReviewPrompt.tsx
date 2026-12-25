"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ChevronRight, NotebookPen } from "lucide-react";
import { addDays, formatDateKey, getWeekStart } from "@/features/calendar/dateUtils";
import { reviewTable } from "@/features/data/reviews/api";

/**
 * 주간 회고 알림 카드. 일요일엔 이번 주, 월요일엔 지난주 회고를 권한다.
 * 그 주 회고를 이미 썼으면 보이지 않는다. 오늘 화면에서만 보인다.
 */
export function WeeklyReviewPrompt({ date }: { date: string }) {
  const today = formatDateKey(new Date());
  const weekday = new Date(`${today}T00:00:00`).getDay();
  const target = weekday === 0 ? { key: "thisWeek", start: getWeekStart(today), label: "이번 주" } : weekday === 1 ? { key: "lastWeek", start: addDays(getWeekStart(today), -7), label: "지난주" } : null;
  const [hasReview, setHasReview] = useState<boolean | null>(null);

  useEffect(() => {
    if (!target || date !== today) return;
    let alive = true;
    reviewTable.list().then((rows) => {
      if (alive) setHasReview(rows.some((row) => row.kind === "week" && row.periodStart === target.start && (row.content.trim() || row.aiDraft)));
    }).catch(() => { if (alive) setHasReview(true); });
    return () => { alive = false; };
  }, [date, target?.start, today]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!target || date !== today || hasReview !== false) return null;
  return (
    <Link className="os-card weekly-prompt" href={`/m/insights?view=review&period=${target.key}`}>
      <NotebookPen aria-hidden className="weekly-prompt__icon" size={18} />
      <span className="weekly-prompt__body">
        <strong>{target.label}를 돌아볼 시간이에요</strong>
        <small>한 주 요약을 보고 세 줄만 남겨 보세요.</small>
      </span>
      <ChevronRight aria-hidden size={16} className="os-row__chevron" />
    </Link>
  );
}
