"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Lightbulb, NotebookPen, Sparkles } from "lucide-react";
import { Metric } from "@/components/ui/Metric";
import { MiniChart } from "@/components/ui/MiniChart";
import { SkeletonRows } from "@/components/ui/Skeleton";
import { MOOD_FACES } from "@/components/ui/ScaleInput";
import { showErrorToast, showToast } from "@/components/ui/Toast";
import { formatDateKey } from "@/features/calendar/dateUtils";
import { reviewTable, saveReview } from "@/features/data/reviews/api";
import { AssistantChat } from "@/features/insights/AssistantChat";
import { callAssistant, extractText, type ToolContext } from "@/features/insights/aiClient";
import { buildDailyMetrics, compareSummaries, findCorrelations, formatMinutes, summarizePeriod, type DailyMetric, type PeriodSummary } from "@/features/insights/dailyMetrics";
import { useInsightSources } from "@/features/insights/useInsightSources";
import { addDays, getWeekStart } from "@/features/workout/workoutMetrics";
import type { ReviewKind, ReviewRecord } from "@/types/domain";

type PeriodKey = "thisWeek" | "lastWeek" | "thisMonth" | "lastMonth" | "last30";

const PERIODS: Array<{ key: PeriodKey; label: string }> = [
  { key: "thisWeek", label: "이번 주" },
  { key: "lastWeek", label: "지난 주" },
  { key: "thisMonth", label: "이번 달" },
  { key: "lastMonth", label: "지난 달" },
  { key: "last30", label: "30일" },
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
  const summaryMetrics: Array<{ label: string; value?: string; unit?: string; delta?: string; tone?: "up" | "down" }> = [
    { label: "운동", value: summary.workoutCount ? `${summary.workoutCount}` : undefined, unit: "회", delta: delta.workoutCount ? signed(delta.workoutCount, `${Math.abs(delta.workoutCount)}회`) : undefined, tone: toneOf(delta.workoutCount) },
    { label: "지출", value: summary.totalSpend ? `₩${summary.totalSpend.toLocaleString("ko-KR")}` : undefined, delta: delta.spend ? signed(delta.spend, `₩${Math.abs(delta.spend).toLocaleString("ko-KR")}`) : undefined, tone: toneOf(delta.spend, true) },
    { label: "평균 수면", value: summary.avgSleepMinutes ? formatMinutes(summary.avgSleepMinutes) : undefined, delta: delta.sleepMinutes ? signed(delta.sleepMinutes, `${Math.abs(Math.round(delta.sleepMinutes))}분`) : undefined, tone: toneOf(delta.sleepMinutes) },
    { label: "평균 기분", value: summary.avgMood ? `${MOOD_FACES[Math.round(summary.avgMood) - 1]} ${summary.avgMood}` : undefined, delta: delta.mood ? signed(delta.mood, `${Math.abs(delta.mood)}`) : undefined, tone: toneOf(delta.mood) },
    { label: "할 일", value: summary.taskCompletion !== undefined ? `${Math.round(summary.taskCompletion * 100)}` : undefined, unit: "%", delta: delta.taskCompletion ? signed(delta.taskCompletion, `${Math.abs(Math.round(delta.taskCompletion * 100))}%p`) : undefined, tone: toneOf(delta.taskCompletion) },
    { label: "습관", value: summary.habitCompletion !== undefined ? `${Math.round(summary.habitCompletion * 100)}` : undefined, unit: "%" },
    { label: "기상", value: summary.avgWakeTime },
    { label: "취침", value: summary.avgBedTime },
  ];
  const periodWord = PERIODS.find((item) => item.key === periodKey)?.label ?? "이 기간";
  const highlights: Array<{ icon: string; text: string }> = [];
  if (summary.workoutCount) highlights.push({ icon: "🏃", text: `${periodWord} 운동 ${summary.workoutCount}회, ${summary.workoutMinutes}분${delta.workoutCount ? ` — 직전 기간보다 ${Math.abs(delta.workoutCount)}회 ${delta.workoutCount > 0 ? "많아요" : "적어요"}` : ""}` });
  else if (previous.workoutCount) highlights.push({ icon: "🏃", text: `${periodWord}엔 아직 운동 기록이 없어요. 직전 기간엔 ${previous.workoutCount}회 했어요.` });
  if (summary.topCategories[0]) highlights.push({ icon: "⏱️", text: `'${summary.topCategories[0].name}'에 가장 많은 시간(${formatMinutes(summary.topCategories[0].minutes)})을 썼어요.` });
  if (summary.totalSpend) highlights.push({ icon: "💳", text: `지출 ₩${summary.totalSpend.toLocaleString("ko-KR")}${delta.spend ? ` — 직전 기간보다 ₩${Math.abs(delta.spend).toLocaleString("ko-KR")} ${delta.spend > 0 ? "늘었어요" : "줄었어요"}` : ""}` });
  if (summary.topPeople[0]) highlights.push({ icon: "👥", text: `${withParticle(summary.topPeople[0].name)} 가장 자주 함께했어요 (${summary.topPeople[0].days}일).` });
  if (summary.avgSleepMinutes) highlights.push({ icon: "🌙", text: `평균 수면 ${formatMinutes(summary.avgSleepMinutes)}${delta.sleepMinutes ? ` — 직전 기간보다 ${Math.abs(Math.round(delta.sleepMinutes))}분 ${delta.sleepMinutes > 0 ? "더 잤어요" : "덜 잤어요"}` : ""}` });
  if (patterns[0] && patterns[0].strength !== "weak") highlights.push({ icon: "💡", text: patterns[0].sentence });
  const missingMetrics = summaryMetrics.filter((item) => !item.value && ["평균 수면", "평균 기분", "할 일"].includes(item.label)).map((item) => item.label.replace("평균 ", ""));

  return (
    <div className="life-page">
      <div className="os-page">
        <div className="os-seg os-seg--wide" role="tablist" aria-label="인사이트 보기">
          {([["overview", "한눈에"], ["review", "회고"], ["ask", "물어보기"]] as const).map(([key, text]) => (
            <button aria-selected={view === key} className={view === key ? "os-seg__item os-seg__item--active" : "os-seg__item"} key={key} onClick={() => setView(key)} role="tab" type="button">{text}</button>
          ))}
        </div>

        {view !== "ask" ? <div className="insights-period">
          <div className="os-seg os-seg--scroll" role="radiogroup" aria-label="기간">
            {PERIODS.map((item) => <button aria-checked={periodKey === item.key} className={periodKey === item.key ? "os-seg__item os-seg__item--active" : "os-seg__item"} key={item.key} onClick={() => setPeriodKey(item.key)} role="radio" type="button">{item.label}</button>)}
          </div>
          <span className="os-muted">{label(period.start)} – {label(period.end)}</span>
        </div> : null}

        {view === "overview" ? (
          <>
        {!isLoading && highlights.length ? (
          <section className="os-card insights-highlights" aria-label="하이라이트">
            <div className="os-card__head"><strong><Sparkles aria-hidden size={15} /> 하이라이트</strong><span className="os-muted">{PERIODS.find((item) => item.key === periodKey)?.label}</span></div>
            <ul>
              {highlights.map((item) => <li key={item.text}><span aria-hidden>{item.icon}</span><p>{item.text}</p></li>)}
            </ul>
          </section>
        ) : null}

        <section className="os-card" aria-label="기간 요약">
          <div className="os-card__head">
            <strong>요약</strong>
            <span className="os-muted">{isLoading ? "불러오는 중" : `${summary.recordedDays}/${summary.days}일 기록 · 증감은 직전 기간 대비`}</span>
          </div>
          {isLoading ? <SkeletonRows count={2} /> : (
            <>
              <div className="os-metrics os-metrics--wrap">
                {summaryMetrics.filter((item) => item.value).map((item) => <Metric delta={item.delta} key={item.label} label={item.label} tone={item.tone} unit={item.unit} value={item.value ?? ""} />)}
              </div>
              {missingMetrics.length ? <p className="os-hint">아직 {missingMetrics.join("·")} 기록이 없어요. 하루 화면에서 체크인과 취침·기상을 남기면 여기에 함께 보여요.</p> : null}
            </>
          )}
        </section>

        {hasMood || hasSleep || hasSpend ? (
          <div className="os-grid-2">
            {hasMood ? (
              <section className="os-card">
                <div className="os-card__head"><strong>기분</strong><span className="os-muted">1~5점</span></div>
                <MiniChart ariaLabel="날짜별 기분" formatValue={(value) => `${value}점`} kind="line" points={metrics.filter((day) => day.mood ?? day.activityMood).map((day) => ({ label: label(day.date), value: day.mood ?? day.activityMood ?? 0, detail: `${day.date}${day.highlight ? ` · ${day.highlight}` : ""}` }))} />
              </section>
            ) : null}
            {hasSleep ? (
              <section className="os-card">
                <div className="os-card__head"><strong>수면</strong><span className="os-muted">취침→기상</span></div>
                <MiniChart ariaLabel="날짜별 수면 시간" formatValue={(value) => formatMinutes(value)} points={metrics.map((day) => ({ label: label(day.date), value: day.sleepMinutes ?? 0, detail: `${day.date} · ${day.bedTime ?? "?"} → ${day.wakeTime ?? "?"}` }))} />
              </section>
            ) : null}
            {hasSpend ? (
              <section className="os-card">
                <div className="os-card__head"><strong>지출</strong><span className="os-muted">일별 합계</span></div>
                <MiniChart ariaLabel="날짜별 지출" formatValue={(value) => `₩${value.toLocaleString("ko-KR")}`} points={metrics.map((day) => ({ label: label(day.date), value: day.spend, detail: day.date }))} />
              </section>
            ) : null}
          </div>
        ) : null}

        {summary.topCategories.length || summary.topPeople.length || summary.topPlaces.length ? (
          <div className="os-grid-2">
            {summary.topCategories.length ? (
              <section className="os-card">
                <div className="os-card__head"><strong>시간을 쓴 곳</strong><span className="os-muted">시간이 있는 활동</span></div>
                <RankList items={summary.topCategories.map((item) => ({ name: item.name, value: item.minutes, text: formatMinutes(item.minutes) }))} />
              </section>
            ) : null}
            {summary.topPeople.length || summary.topPlaces.length ? (
              <section className="os-card">
                <div className="os-card__head"><strong>함께한 사람 · 장소</strong><span className="os-muted">날 수</span></div>
                {summary.topPeople.length ? <RankList items={summary.topPeople.map((item) => ({ name: item.name, value: item.days, text: `${item.days}일` }))} /> : null}
                {summary.topPlaces.length ? <><span className="os-subhead">장소</span><RankList items={summary.topPlaces.slice(0, 4).map((item) => ({ name: item.name, value: item.days, text: `${item.days}일` }))} /></> : null}
              </section>
            ) : null}
          </div>
        ) : null}

        <section className="os-card">
          <div className="os-card__head"><strong><Lightbulb aria-hidden size={15} /> 발견한 패턴</strong><span className="os-muted">최근 90일 · 경향이며 인과가 아니에요</span></div>
          {patterns.length === 0 ? <p className="os-muted">체크인(기분·에너지)과 취침·기상을 2주 이상 남기면 나만의 패턴이 나타나요.</p> : (
            <ul className="pattern-list">
              {patterns.map((pattern) => <li className={`pattern-list__item pattern-list__item--${pattern.strength}`} key={pattern.id}><span>{pattern.sentence}</span><small>{pattern.strength === "strong" ? "뚜렷함" : pattern.strength === "moderate" ? "보통" : "약함"} · n={pattern.n}</small></li>)}
            </ul>
          )}
        </section>

          </>
        ) : null}

        {view === "review" ? <><ReviewEditor context={context} kind={period.kind} metrics={metrics} patterns={patterns.map((pattern) => pattern.sentence)} periodEnd={period.end} periodStart={period.start} previous={previous} summary={summary} /><PastReviews /></> : null}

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
  kind: ReviewKind;
  metrics: DailyMetric[];
  patterns: string[];
  periodEnd: string;
  periodStart: string;
  previous: PeriodSummary;
  summary: PeriodSummary;
};

function ReviewEditor({ context, kind, metrics, patterns, periodEnd, periodStart, previous, summary }: ReviewEditorProps) {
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
      const saved = await saveReview({ ...base, kind, periodStart, periodEnd, content, title: `${periodStart} ~ ${periodEnd} 회고`, metrics: { summary, patterns } });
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
        <strong><NotebookPen aria-hidden size={15} /> {kind === "week" ? "주간" : kind === "month" ? "월간" : "기간"} 회고</strong>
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
