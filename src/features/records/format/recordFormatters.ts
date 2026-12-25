export function formatWon(amount: number) {
  return `${new Intl.NumberFormat("ko-KR").format(amount)}원`;
}

/** 좁은 자리용 금액: 12,000원 / 3.4만원 / 140만원 / 1.2억원 */
export function formatWonCompact(amount: number) {
  const sign = amount < 0 ? "−" : "";
  const value = Math.abs(amount);
  if (value >= 100_000_000) return `${sign}${trimZero((value / 100_000_000).toFixed(1))}억원`;
  if (value >= 1_000_000) return `${sign}${Math.round(value / 10_000).toLocaleString("ko-KR")}만원`;
  if (value >= 100_000) return `${sign}${trimZero((value / 10_000).toFixed(1))}만원`;
  return `${sign}${new Intl.NumberFormat("ko-KR").format(value)}원`;
}

function trimZero(value: string) {
  return value.endsWith(".0") ? value.slice(0, -2) : value;
}

export function formatRunDuration(durationSeconds: number) {
  const minutes = Math.floor(durationSeconds / 60);
  const seconds = Math.round(durationSeconds % 60);
  if (minutes <= 0) return `${seconds}초`;
  return seconds > 0 ? `${minutes}분 ${seconds}초` : `${minutes}분`;
}

export function formatWeightMeasurementMeta(measuredAtTime?: string, measuredFasted = true) {
  const parts: string[] = [];
  if (measuredAtTime) parts.push(measuredAtTime);
  parts.push(measuredFasted ? "6시간 이상 공복" : "공복 미충족");
  return parts.join(" · ");
}

export function getLinkedTargetTypeLabel(type?: "todo" | "event" | "activity" | "photo" | "daily_log" | "recurring") {
  if (type === "recurring") return "반복 지출";
  if (type === "todo") return "할 일";
  if (type === "event") return "이벤트";
  if (type === "activity") return "활동";
  return "날짜";
}

export function formatActivityTime(activity: Pick<LifeActivityRecord, "endTime" | "isAllDay" | "startTime">) {
  if (activity.isAllDay || !activity.startTime) return "시간 미정";
  return activity.endTime ? `${activity.startTime}-${activity.endTime}` : activity.startTime;
}

import type { ExpenseCategory, IncomeCategory, LifeActivityRecord } from "@/types/domain";

export function formatRecordContextMeta(date: string, startDate: string, endDate?: string, startTime?: string, endTime?: string, isAllDay = true, companions?: string) {
  const range = endDate && endDate !== startDate ? `${startDate}~${endDate}` : date;
  const time = isAllDay ? "하루종일" : endTime ? `${startTime ?? "시간 미정"}-${endTime}` : startTime ?? "시간 미정";
  return [range, time, companions ? `함께한 사람 · ${companions}` : null].filter(Boolean).join(" · ");
}

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  culture: "문화",
  education: "교육",
  etc: "기타",
  food: "식비",
  health: "건강",
  housing: "주거",
  shopping: "쇼핑",
  transport: "교통",
};

export const INCOME_CATEGORY_LABELS: Record<IncomeCategory, string> = {
  business: "사업",
  etc: "기타",
  gift: "선물",
  investment: "투자",
  refund: "환급",
  salary: "급여",
  side: "부수입",
};
