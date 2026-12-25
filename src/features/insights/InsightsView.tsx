"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { ChevronRight, Dumbbell, Lightbulb, ListChecks, Moon, NotebookPen, Repeat, Smile, Sparkles, WalletCards, type LucideIcon } from "lucide-react";
import { MiniChart } from "@/components/ui/MiniChart";
import { SkeletonRows } from "@/components/ui/Skeleton";
import { MOOD_FACES } from "@/components/ui/ScaleInput";
import { showErrorToast, showToast } from "@/components/ui/Toast";
import { addDays, formatDateKey, getWeekStart } from "@/features/calendar/dateUtils";
import { reviewTable, saveReview } from "@/features/data/reviews/api";
import { GoalsCard } from "@/features/goals/GoalsCard";
import { WeeklyReportCard } from "@/features/insights/WeeklyReportCard";
import { AssistantChat } from "@/features/insights/AssistantChat";
import { callAssistant, extractText, type ToolContext } from "@/features/insights/aiClient";
import { buildDailyMetrics, compareSummaries, findCorrelations, formatMinutes, summarizePeriod, type DailyMetric, type PeriodSummary } from "@/features/insights/dailyMetrics";
import { useInsightSources } from "@/features/insights/useInsightSources";

import type { ReviewKind, ReviewRecord } from "@/types/domain";

type TrendKey = "mood" | "sleep" | "spend";
type RankKey = "time" | "people" | "places";
type SystemRow = { key: string; icon: LucideIcon; label: string; href: string; value?: string; sub?: string; delta?: string; tone?: "up" | "down" };

type PeriodKey = "thisWeek" | "lastWeek" | "thisMonth" | "lastMonth" | "last30";

const PERIODS: Array<{ key: PeriodKey; label: string }> = [
  { key: "thisWeek", label: "이번 주" },
  { key: "lastWeek", label: "지난 주" },
  { key: "thisMonth", label: "이번 달" },
  { key: "lastMonth", label: "지난 달" },
];

function resolvePeriod(key: PeriodKey, today: string): { start: string; end: string; kind: ReviewKind; prevStart: string; prevEnd: string } {
  if (key === "thisWeek" || key === "lastWeek") {
    const start = key === "thisWeek" ? getWeekStart(today) : addDays(getWeekStart(today), -7);
    return { start, end: key === "thisWeek" ? today : addDays(start, 6), kind: "week", prevStart: addDays(start, -7), prevEnd: addDays(start, -1) };
  }
  if (key === "thisMonth" || key === "lastMonth") {
    const date = new Date(`${today}T00:00:00`);
    const first = new Date(date.getFullYear(), date.getMonth() - (key === "lastMonth" ? 1 : 0), 1);
    const last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
    const prevFirst = new Date(first.getFullYear(), first.getMonth() - 1, 1);
    const start = formatDateKey(first);
    return { start, end: key === "thisMonth" ? today : formatDateKey(last), kind: "month", prevStart: formatDateKey(prevFirst), prevEnd: addDays(start, -1) };
  }
  const start = addDays(today, -29);
  return { start, end: today, kind: "custom", prevStart: addDays(start, -30), prevEnd: addDays(start, -1) };
}

export function InsightsView() {
  const { context, isLoading } = useInsightSources();
  const [periodKey, setPeriodKey] = useState<PeriodKey>("thisWeek");
  const [view, setView] = useState<"overview" | "review" | "ask">("overview");
  const [trend, setTrend] = useState<TrendKey>("mood");
  const [rank, setRank] = useState<RankKey>("time");
  // 검색 화면의 '물어보기' 링크(?view=ask)로 들어오면 대화부터 연다.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requested = params.get("view");
    if (requested === "ask" || requested === "review") setView(requested);
    // 주간 회고 알림(?period=lastWeek)에서 들어오면 그 주를 연다.
    const requestedPeriod = params.get("period");
    if (PERIODS.some((item) => item.key === requestedPeriod)) setPeriodKey(requestedPeriod as PeriodKey);
  }, []);
  const today = formatDateKey(new Date());
  const period = resolvePeriod(periodKey, today);

  const metrics = useMemo(() => buildDailyMetrics(context, period.start, period.end), [context, period.end, period.start]);
  const summary = useMemo(() => summarizePeriod(metrics), [metrics]);
  const previous = useMemo(() => summarizePeriod(buildDailyMetrics(context, period.prevStart, period.prevEnd)), [context, period.prevEnd, period.prevStart]);
  const delta = compareSummaries(summary, previous);
  // 패턴은 표본이 필요해 최근 90일로 본다.
  const patterns = useMemo(() => findCorrelations(buildDailyMetrics(context, addDays(today, -89), today)), [context, today]);

  const label = (date: string) => date.slice(5).replace("-", "/");
  const hasMood = metrics.some((day) => day.mood ?? day.activityMood);
  const hasSleep = metrics.some((day) => day.sleepMinutes);
  const hasSpend = metrics.some((day) => day.spend);
  const signed = (value: number, text: string) => `${value > 0 ? "+" : "−"}${text}`;
  const toneOf = (value: number | undefined, invert = false): "up" | "down" | undefined => (!value ? undefined : (value > 0) !== invert ? "up" : "down");
  // 시스템별 한 줄: 각 시스템과 같은 이름·아이콘으로 보여 주고, 누르면 그 시스템으로 간다.
  const systemRows: SystemRow[] = [
    { key: "workout", icon: Dumbbell, label: "운동", href: "/m/other?view=workout", value: summary.workoutCount ? `${summary.workoutCount}회` : undefined, sub: summary.workoutMinutes ? formatMinutes(summary.workoutMinutes) : undefined, delta: delta.workoutCount ? signed(delta.workoutCount, `${Math.abs(delta.workoutCount)}회`) : undefined, tone: toneOf(delta.workoutCount) },
    { key: "tasks", icon: ListChecks, label: "할 일", href: "/m/plan", value: summary.taskCompletion !== undefined ? `${Math.round(summary.taskCompletion * 100)}%` : undefined, sub: summary.tasksPlanned ? `${summary.tasksDone}/${summary.tasksPlanned}개 완료` : undefined, delta: delta.taskCompletion ? signed(delta.taskCompletion, `${Math.abs(Math.round(delta.taskCompletion * 100))}%p`) : undefined, tone: toneOf(delta.taskCompletion) },
    { key: "habits", icon: Repeat, label: "습관", href: "/m/plan", value: summary.habitCompletion !== undefined ? `${Math.round(summary.habitCompletion * 100)}%` : undefined, sub: "예정한 날 대비" },
    { key: "spend", icon: WalletCards, label: "지출", href: "/m/other?view=ledger", value: summary.totalSpend ? `₩${summary.totalSpend.toLocaleString("ko-KR")}` : undefined, delta: delta.spend ? signed(delta.spend, `₩${Math.abs(delta.spend).toLocaleString("ko-KR")}`) : undefined, tone: toneOf(delta.spend, true) },
    { key: "sleep", icon: Moon, label: "수면", href: "/m/day", value: summary.avgSleepMinutes ? formatMinutes(summary.avgSleepMinutes) : summary.avgWakeTime ? `기상 ${summary.avgWakeTime}` : undefined, sub: [summary.avgBedTime ? `취침 ${summary.avgBedTime}` : "", summary.avgSleepMinutes && summary.avgWakeTime ? `기상 ${summary.avgWakeTime}` : ""].filter(Boolean).join(" · ") || undefined, delta: delta.sleepMinutes ? signed(delta.sleepMinutes, `${Math.abs(Math.round(delta.sleepMinutes))}분`) : undefined, tone: toneOf(delta.sleepMinutes) },
    { key: "mood", icon: Smile, label: "기분", href: "/m/day", value: summary.avgMood ? `${MOOD_FACES[Math.round(summary.avgMood) - 1]} ${summary.avgMood}` : undefined, delta: delta.mood ? signed(delta.mood, `${Math.abs(delta.mood)}`) : undefined, tone: toneOf(delta.mood) },
  ];
  const filledRows = systemRows.filter((row) => row.value);
  const emptyRows = systemRows.filter((row) => !row.value);
  const periodWord = PERIODS.find((item) => item.key === periodKey)?.label ?? "이 기간";
  // 발견: 숫자로는 안 보이는 것만 최대 3줄. 패턴도 여기로 합친다.
  const findings: string[] = [];
  if (!summary.workoutCount && previous.workoutCount) findings.push(`${periodWord}엔 아직 운동 기록이 없어요. 직전 기간엔 ${previous.workoutCount}회 했어요.`);
  if (summary.topCategories[0]) findings.push(`'${summary.topCategories[0].name}'에 가장 많은 시간(${formatMinutes(summary.topCategories[0].minutes)})을 썼어요.`);
  if (summary.topPeople[0]) findings.push(`${withParticle(summary.topPeople[0].name)} 가장 자주 함께했어요 (${summary.topPeople[0].days}일).`);
  for (const pattern of patterns) if (pattern.strength !== "weak" && findings.length < 4) findings.push(pattern.sentence);

  const trendTabs = ([
    hasMood ? { key: "mood", label: "기분" } : null,
    hasSleep ? { key: "sleep", label: "수면" } : null,
    hasSpend ? { key: "spend", label: "지출" } : null,
  ].filter(Boolean) as Array<{ key: TrendKey; label: string }>);
  const activeTrend = trendTabs.find((item) => item.key === trend)?.key ?? trendTabs[0]?.key;
  const rankTabs = ([
    summary.topCategories.length ? { key: "time", label: "시간" } : null,
    summary.topPeople.length ? { key: "people", label: "사람" } : null,
    summary.topPlaces.length ? { key: "places", label: "장소" } : null,
  ].filter(Boolean) as Array<{ key: RankKey; label: string }>);
  const activeRank = rankTabs.find((item) => item.key === rank)?.key ?? rankTabs[0]?.key;

  const periodSelect = (
    <select aria-label="기간" className="insights-period-select" onChange={(event) => setPeriodKey(event.target.value as PeriodKey)} value={periodKey}>
      {PERIODS.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
    </select>
  );

  return (
    <div className="life-page">
      <div className="os-page">
        <div className="os-seg os-seg--wide" role="tablist" aria-label="인사이트 보기">
          {([["overview", "한눈에"], ["review", "회고"], ["ask", "물어보기"]] as const).map(([key, text]) => (
            <button aria-selected={view === key} className={view === key ? "os-seg__item os-seg__item--active" : "os-seg__item"} key={key} onClick={() => setView(key)} role="tab" type="button">{text}</button>
          ))}
        </div>

        {view === "overview" ? (
          <>
            <WeeklyReportCard placement="insights" />
            <section className="os-card insights-summary" aria-label="기간 요약">
              <div className="os-card__head">
                {periodSelect}
                <span className="os-muted" title="증감은 직전 기간 대비">{label(period.start)} – {label(period.end)} · {isLoading ? "불러오는 중" : `${summary.recordedDays}/${summary.days}일 기록`}</span>
              </div>
              {isLoading ? <SkeletonRows count={3} /> : (
                <>
                  {filledRows.length ? (
                    <ul className="insight-rows">
                      {filledRows.map((row) => (
                        <li key={row.key}>
                          <Link className="insight-row" href={row.href}>
                            <span className="insight-row__icon"><row.icon aria-hidden size={16} /></span>
                            <span className="insight-row__label"><strong>{row.label}</strong>{row.sub ? <small>{row.sub}</small> : null}</span>
                            <span className="insight-row__value"><strong>{row.value}</strong>{row.delta ? <em className={row.tone ? `os-metric__delta os-metric__delta--${row.tone}` : "os-metric__delta"}>{row.delta}</em> : null}</span>
                            <ChevronRight aria-hidden className="insight-row__chevron" size={15} />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : <div className="plan-empty"><strong>{periodWord} 기록이 아직 없어요</strong><span>활동이나 할 일을 남기면 여기에 모여요.</span></div>}
                  {emptyRows.length && filledRows.length ? <p className="os-hint">아직 없음: {emptyRows.map((row) => row.label).join(" · ")}</p> : null}
                </>
              )}
            </section>

            <GoalsCard context={context} />

            {!isLoading && findings.length ? (
              <section className="os-card" aria-label="발견">
                <div className="os-card__head"><strong><Lightbulb aria-hidden size={15} /> 발견</strong><span className="os-muted" title="경향이며 인과가 아니에요">기록에서 찾은 것</span></div>
                <ul className="insight-findings">
                  {findings.slice(0, 4).map((text) => <li key={text}>{text}</li>)}
                </ul>
              </section>
            ) : null}

            {!isLoading && activeTrend ? (
              <section className="os-card" aria-label="흐름">
                <div className="os-card__head">
                  <strong>흐름</strong>
                  {trendTabs.length > 1 ? (
                    <div className="os-seg os-seg--sm" role="radiogroup" aria-label="흐름 항목">
                      {trendTabs.map((item) => <button aria-checked={activeTrend === item.key} className={activeTrend === item.key ? "os-seg__item os-seg__item--active" : "os-seg__item"} key={item.key} onClick={() => setTrend(item.key)} role="radio" type="button">{item.label}</button>)}
                    </div>
                  ) : <span className="os-muted">{trendTabs[0]?.label}</span>}
                </div>
                {activeTrend === "mood" ? <MiniChart ariaLabel="날짜별 기분" formatValue={(value) => `${value}점`} kind="line" points={metrics.filter((day) => day.mood ?? day.activityMood).map((day) => ({ label: label(day.date), value: day.mood ?? day.activityMood ?? 0, detail: `${day.date}${day.highlight ? ` · ${day.highlight}` : ""}` }))} /> : null}
                {activeTrend === "sleep" ? <MiniChart ariaLabel="날짜별 수면 시간" formatValue={(value) => formatMinutes(value)} points={metrics.map((day) => ({ label: label(day.date), value: day.sleepMinutes ?? 0, detail: `${day.date} · ${day.bedTime ?? "?"} → ${day.wakeTime ?? "?"}` }))} /> : null}
                {activeTrend === "spend" ? <MiniChart ariaLabel="날짜별 지출" formatValue={(value) => `₩${value.toLocaleString("ko-KR")}`} points={metrics.map((day) => ({ label: label(day.date), value: day.spend, detail: day.date }))} /> : null}
              </section>
            ) : null}

            {!isLoading && activeRank ? (
              <section className="os-card" aria-label="많이 한 것">
                <div className="os-card__head">
                  <strong>많이 한 것</strong>
                  {rankTabs.length > 1 ? (
                    <div className="os-seg os-seg--sm" role="radiogroup" aria-label="순위 항목">
                      {rankTabs.map((item) => <button aria-checked={activeRank === item.key} className={activeRank === item.key ? "os-seg__item os-seg__item--active" : "os-seg__item"} key={item.key} onClick={() => setRank(item.key)} role="radio" type="button">{item.label}</button>)}
                    </div>
                  ) : <span className="os-muted">{rankTabs[0]?.label}</span>}
                </div>
                {activeRank === "time" ? <RankList items={summary.topCategories.slice(0, 5).map((item) => ({ name: item.name, value: item.minutes, text: formatMinutes(item.minutes) }))} /> : null}
                {activeRank === "people" ? <RankList items={summary.topPeople.slice(0, 5).map((item) => ({ name: item.name, value: item.days, text: `${item.days}일` }))} /> : null}
                {activeRank === "places" ? <RankList items={summary.topPlaces.slice(0, 5).map((item) => ({ name: item.name, value: item.days, text: `${item.days}일` }))} /> : null}
              </section>
            ) : null}
          </>
        ) : null}

        {view === "review" ? <><ReviewEditor context={context} periodControl={periodSelect} kind={period.kind} metrics={metrics} patterns={patterns.map((pattern) => pattern.sentence)} periodEnd={period.end} periodStart={period.start} previous={previous} summary={summary} /><PastReviews /></> : null}

        {view === "ask" ? <AssistantChat context={context} /> : null}
      </div>
    </div>
  );
}

function RankList({ items }: { items: Array<{ name: string; value: number; text: string }> }) {
  const max = Math.max(...items.map((item) => item.value), 1);
  return (
    <ul className="rank-list">
      {items.map((item) => (
        <li key={item.name}>
          <span className="rank-list__name">{item.name}</span>
          <span className="rank-list__bar"><span style={{ width: `${(item.value / max) * 100}%` }} /></span>
          <span className="rank-list__value">{item.text}</span>
        </li>
      ))}
    </ul>
  );
}

type ReviewEditorProps = {
  context: ToolContext;
  periodControl: ReactNode;
  kind: ReviewKind;
  metrics: DailyMetric[];
  patterns: string[];
  periodEnd: string;
  periodStart: string;
  previous: PeriodSummary;
  summary: PeriodSummary;
};

function ReviewEditor({ context, periodControl, kind, metrics, patterns, periodEnd, periodStart, previous, summary }: ReviewEditorProps) {
  const [review, setReview] = useState<ReviewRecord | null>(null);
  const [content, setContent] = useState("");
  const [isDrafting, setIsDrafting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    reviewTable.list({ kind, period_start: periodStart })
      .then((rows) => {
        if (!alive) return;
        setReview(rows[0] ?? null);
        setContent(rows[0]?.content ?? "");
      })
      .catch(() => undefined);
    return () => { alive = false; };
  }, [kind, periodStart]);

  const draft = async () => {
    setIsDrafting(true);
    try {
      const logsByDate = new Map<string, string[]>();
      for (const log of context.dailyLogs) if (log.date >= periodStart && log.date <= periodEnd) logsByDate.set(log.date, [...(logsByDate.get(log.date) ?? []), log.content.slice(0, 300)]);
      const days = metrics.map((day) => ({
        date: day.date,
        mood: day.mood, energy: day.energy, stress: day.stress,
        sleep: day.sleepMinutes ? formatMinutes(day.sleepMinutes) : undefined,
        activities: context.activities.filter((item) => item.date === day.date).slice(0, 12).map((item) => `${item.startTime ?? ""} ${item.title}${item.companions ? ` (with ${item.companions})` : ""}`.trim()),
        workout: day.workoutMinutes || undefined,
        spend: day.spend || undefined,
        tasks: day.tasksPlanned ? `${day.tasksDone}/${day.tasksPlanned}` : undefined,
        highlight: day.highlight,
        logs: logsByDate.get(day.date),
      }));
      const payload = { period: { start: periodStart, end: periodEnd, kind }, summary, previousSummary: previous, patterns, days };
      const result = await callAssistant("review", [{ role: "user", content: `다음 기록으로 회고 초안을 써 주세요.\n\n${JSON.stringify(payload)}` }]);
      const text = extractText(result.content);
      if (!text) throw new Error(result.error ?? "초안이 비어 있어요.");
      setContent((current) => (current.trim() ? `${current}\n\n---\n\n${text}` : text));
      setReview((current) => ({ ...(current ?? emptyReview(kind, periodStart, periodEnd)), aiDraft: text }));
      showToast("AI 초안을 만들었어요. 내 말로 다듬어 저장하세요.");
    } catch (error) {
      showErrorToast(error, "초안을 만들지 못했어요.");
    } finally {
      setIsDrafting(false);
    }
  };

  const save = async () => {
    setIsSaving(true);
    try {
      const base = review ?? emptyReview(kind, periodStart, periodEnd);
      const saved = await saveReview({ ...base, kind, periodStart, periodEnd, content, title: `${periodStart} ~ ${periodEnd} 회고`, metrics: { ...(base.metrics ?? {}), summary, patterns } });
      if (saved) setReview(saved);
      showToast("회고를 저장했어요.");
    } catch (error) {
      showErrorToast(error, "회고를 저장하지 못했어요. DB 갱신(supabase/patch.sql)이 적용됐는지 확인해 주세요.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section className="os-card review-editor" aria-label="회고">
      <div className="os-card__head">
        <strong className="review-editor__title"><NotebookPen aria-hidden size={15} /> {periodControl} 회고</strong>
        <span className="os-muted">{review?.updatedAt ? `저장됨 ${review.updatedAt.slice(0, 10)}` : "아직 없음"}</span>
      </div>
      <textarea aria-label="회고 내용" onChange={(event) => setContent(event.target.value)} placeholder={"이번 기간을 돌아보며 적어 보세요.\n· 잘된 것 / 아쉬운 것 / 다음에 시도할 것"} rows={6} value={content} />
      <div className="os-action-row">
        <button className="os-btn" disabled={isDrafting} onClick={() => void draft()} type="button"><Sparkles aria-hidden size={14} /> {isDrafting ? "초안 쓰는 중..." : "AI 초안 만들기"}</button>
        <button className="os-btn os-btn--primary" disabled={isSaving || !content.trim()} onClick={() => void save()} type="button">{isSaving ? "저장 중..." : "회고 저장"}</button>
        <Link className="os-btn os-btn--ghost" href={`/m/day?date=${periodStart}`}>기간 첫날 보기</Link>
      </div>
    </section>
  );
}

function PastReviews() {
  const [reviews, setReviews] = useState<ReviewRecord[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    reviewTable.list().then((rows) => { if (alive) setReviews(rows.filter((row) => row.content.trim())); }).catch(() => undefined);
    return () => { alive = false; };
  }, []);
  if (reviews.length === 0) return null;
  return (
    <section className="os-card" aria-label="지난 회고">
      <div className="os-card__head"><strong>지난 회고</strong><span className="os-muted">{reviews.length}개</span></div>
      <ul className="os-list os-list--tight">
        {reviews.slice(0, 24).map((review) => (
          <li className="past-review" key={review.id}>
            <button className="past-review__head" onClick={() => setOpenId((current) => (current === review.id ? null : review.id))} type="button">
              <strong>{review.periodStart.slice(5).replace("-", "/")} – {review.periodEnd.slice(5).replace("-", "/")}</strong>
              <span className="os-muted">{review.kind === "week" ? "주간" : review.kind === "month" ? "월간" : "기간"}</span>
            </button>
            <p className={openId === review.id ? "past-review__body past-review__body--open" : "past-review__body"}>{review.content}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** 받침 유무로 '와/과'를 고른다. 한글이 아니면 둘 다 표기한다. */
function withParticle(name: string) {
  const code = name.charCodeAt(name.length - 1) - 0xac00;
  if (code < 0 || code > 11171) return `${name}와(과)`;
  return `${name}${code % 28 === 0 ? "와" : "과"}`;
}

function emptyReview(kind: ReviewKind, periodStart: string, periodEnd: string): ReviewRecord {
  return { id: `review-${periodStart}`, kind, periodStart, periodEnd, title: "", content: "", metrics: {} };
}
