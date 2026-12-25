/**
 * 자동 주간 리포트. 숫자·변화·기억할 순간은 기록에서 직접 계산한다(AI 없이도 완성된 리포트).
 * AI는 그 위에 세 줄 요약만 덧붙인다.
 */
import { addDays } from "@/features/calendar/dateUtils";
import { buildDailyMetrics, formatMinutes, summarizePeriod, type InsightSources, type PeriodSummary } from "@/features/insights/dailyMetrics";

export type ReportStat = { label: string; value: string; note?: string };
export type ReportChange = { text: string; tone: "up" | "down" | "neutral" };

export type WeeklyReport = {
  start: string;
  end: string;
  summary: PeriodSummary;
  previous: PeriodSummary;
  /** 기록한 날이 너무 적으면 리포트를 보여 주지 않는다 */
  isEnough: boolean;
  stats: ReportStat[];
  changes: ReportChange[];
  moments: Array<{ date: string; text: string }>;
  people: string[];
};

const SPEND_FORMAT = (value: number) => (value >= 10000 ? `${Math.round(value / 1000) / 10}만원` : `${value.toLocaleString("ko-KR")}원`);

function sleepText(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = Math.round(minutes % 60);
  if (!hours) return `${rest}분`;
  return rest ? `${hours}시간 ${rest}분` : `${hours}시간`;
}

/** 지난주와 비교해 눈에 띄는 변화(큰 것부터 최대 4개) */
export function describeChanges(current: PeriodSummary, previous: PeriodSummary): ReportChange[] {
  const changes: Array<ReportChange & { weight: number }> = [];
  if (previous.recordedDays === 0) return [];

  if (current.avgSleepMinutes !== undefined && previous.avgSleepMinutes !== undefined) {
    const diff = Math.round(current.avgSleepMinutes - previous.avgSleepMinutes);
    if (Math.abs(diff) >= 20) changes.push({ text: `평균 수면이 지난주보다 ${sleepText(Math.abs(diff))} ${diff > 0 ? "늘었어요" : "줄었어요"}`, tone: diff > 0 ? "up" : "down", weight: Math.abs(diff) / 20 });
  }
  if (current.avgMood !== undefined && previous.avgMood !== undefined) {
    const diff = Math.round((current.avgMood - previous.avgMood) * 10) / 10;
    if (Math.abs(diff) >= 0.4) changes.push({ text: `평균 기분이 ${diff > 0 ? "좋아졌어요" : "가라앉았어요"} (${previous.avgMood} → ${current.avgMood})`, tone: diff > 0 ? "up" : "down", weight: Math.abs(diff) * 3 });
  }
  const workoutDiff = current.workoutCount - previous.workoutCount;
  if (workoutDiff !== 0 && (current.workoutCount || previous.workoutCount)) {
    changes.push({ text: `운동 ${previous.workoutCount}회 → ${current.workoutCount}회`, tone: workoutDiff > 0 ? "up" : "down", weight: Math.abs(workoutDiff) });
  }
  if (previous.totalSpend > 0 || current.totalSpend > 0) {
    const diff = current.totalSpend - previous.totalSpend;
    const base = Math.max(previous.totalSpend, 1);
    if (Math.abs(diff) / base >= 0.25 && Math.abs(diff) >= 30000) {
      // 지출은 줄면 좋은 쪽
      changes.push({ text: `지출이 지난주보다 ${SPEND_FORMAT(Math.abs(diff))} ${diff > 0 ? "많아요" : "적어요"}`, tone: diff > 0 ? "down" : "up", weight: Math.min(4, Math.abs(diff) / base * 2) });
    }
  }
  if (current.taskCompletion !== undefined && previous.taskCompletion !== undefined) {
    const diff = Math.round((current.taskCompletion - previous.taskCompletion) * 100);
    if (Math.abs(diff) >= 15) changes.push({ text: `할 일 완료율 ${Math.round(previous.taskCompletion * 100)}% → ${Math.round(current.taskCompletion * 100)}%`, tone: diff > 0 ? "up" : "down", weight: Math.abs(diff) / 15 });
  }
  const top = current.topCategories[0];
  const prevTop = previous.topCategories.find((item) => item.name === top?.name);
  if (top && top.minutes >= 120 && (!prevTop || top.minutes - prevTop.minutes >= 180)) {
    changes.push({ text: `'${top.name}'에 가장 많은 시간을 썼어요 (${formatMinutes(top.minutes)})`, tone: "neutral", weight: 1 });
  }

  return changes.sort((a, b) => b.weight - a.weight).slice(0, 4).map(({ text, tone }) => ({ text, tone }));
}

export function buildWeeklyReport(sources: InsightSources, weekStart: string): WeeklyReport {
  const end = addDays(weekStart, 6);
  const summary = summarizePeriod(buildDailyMetrics(sources, weekStart, end));
  const previous = summarizePeriod(buildDailyMetrics(sources, addDays(weekStart, -7), addDays(weekStart, -1)));

  const stats: ReportStat[] = [
    { label: "기록한 날", value: `${summary.recordedDays}/7일` },
    summary.avgSleepMinutes !== undefined ? { label: "평균 수면", value: sleepText(summary.avgSleepMinutes), note: summary.avgBedTime ? `취침 ${summary.avgBedTime}` : undefined } : null,
    summary.avgMood !== undefined ? { label: "평균 기분", value: `${summary.avgMood} / 5` } : null,
    { label: "운동", value: `${summary.workoutCount}회`, note: summary.workoutMinutes ? formatMinutes(summary.workoutMinutes) : undefined },
    { label: "지출", value: SPEND_FORMAT(summary.totalSpend) },
    summary.tasksPlanned ? { label: "할 일", value: `${summary.tasksDone}/${summary.tasksPlanned}`, note: summary.taskCompletion !== undefined ? `${Math.round(summary.taskCompletion * 100)}%` : undefined } : null,
  ].filter(Boolean) as ReportStat[];

  const moments: Array<{ date: string; text: string }> = [];
  const pushMoment = (date: string, text?: string) => {
    const clean = text?.trim();
    if (!clean || moments.some((item) => item.date === date && item.text === clean)) return;
    moments.push({ date, text: clean.length > 60 ? `${clean.slice(0, 58)}…` : clean });
  };
  if (summary.bestDay) pushMoment(summary.bestDay.date, summary.bestDay.highlight ?? "기분이 가장 좋았던 날");
  for (const item of summary.highlights) {
    if (moments.length >= 3) break;
    pushMoment(item.date, item.text);
  }

  return {
    start: weekStart,
    end,
    summary,
    previous,
    isEnough: summary.recordedDays >= 2,
    stats,
    changes: describeChanges(summary, previous),
    moments: moments.sort((a, b) => a.date.localeCompare(b.date)),
    people: summary.topPeople.slice(0, 4).map((item) => item.name),
  };
}

/** AI 세 줄 요약에 넘길 입력(숫자와 짧은 원문만) */
export function buildReportPrompt(report: WeeklyReport, sources: InsightSources) {
  const inWeek = (date: string) => date >= report.start && date <= report.end;
  const days = Array.from({ length: 7 }, (_, index) => addDays(report.start, index)).map((date) => ({
    date,
    activities: sources.activities.filter((item) => item.date === date).slice(0, 10).map((item) => `${item.startTime ?? ""} ${item.title}${item.companions ? ` (with ${item.companions})` : ""}`.trim()),
    logs: sources.dailyLogs.filter((item) => item.date === date).map((item) => item.content.slice(0, 200)),
  })).filter((day) => day.activities.length || day.logs.length);
  return JSON.stringify({
    period: { start: report.start, end: report.end },
    stats: report.stats,
    changes: report.changes.map((item) => item.text),
    moments: report.moments,
    people: report.people,
    topCategories: report.summary.topCategories.slice(0, 4),
    days,
    checkinCount: sources.checkins.filter((item) => inWeek(item.date)).length,
  });
}
