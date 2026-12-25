"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowDownRight, ArrowUpRight, ChevronDown, Minus, NotebookPen, Sparkles, X } from "lucide-react";
import { addDays, formatDateKey, getWeekStart } from "@/features/calendar/dateUtils";
import { reviewTable, saveReview } from "@/features/data/reviews/api";
import { AssistantError, callAssistant, extractText } from "@/features/insights/aiClient";
import { RichAnswer } from "@/features/insights/RichAnswer";
import { useInsightSources } from "@/features/insights/useInsightSources";
import { buildReportPrompt, buildWeeklyReport, type WeeklyReport } from "@/features/insights/weeklyReport";
import type { ReviewRecord } from "@/types/domain";

const DISMISSED_KEY = "dailyos.weeklyReport.dismissed";
const AI_CACHE_KEY = "dailyos.weeklyReport.ai";
const AI_OFF_KEY = "dailyos.weeklyReport.aiOff";

/** 같은 주 요약을 두 곳(하루·인사이트)에서 동시에 요청하지 않게 한 번만 부른다. */
const pending = new Map<string, Promise<string | null>>();

function readCache(weekStart: string) {
  try {
    const cache = JSON.parse(window.localStorage.getItem(AI_CACHE_KEY) ?? "{}") as Record<string, string>;
    return cache[weekStart] ?? null;
  } catch {
    return null;
  }
}

function writeCache(weekStart: string, text: string) {
  try {
    const cache = JSON.parse(window.localStorage.getItem(AI_CACHE_KEY) ?? "{}") as Record<string, string>;
    // 최근 8주만 보관
    const next = Object.fromEntries(Object.entries({ ...cache, [weekStart]: text }).sort(([a], [b]) => b.localeCompare(a)).slice(0, 8));
    window.localStorage.setItem(AI_CACHE_KEY, JSON.stringify(next));
  } catch {
    // 저장 공간이 없으면 캐시만 건너뛴다.
  }
}

/**
 * AI 세 줄 요약: 주마다 한 번만 만든다. 회고 행(reviews.metrics.report)과 기기 캐시에 저장해 다시 부르지 않는다.
 * 서버에 AI 키가 없으면(503) 이 세션 동안 더 시도하지 않는다.
 */
async function loadAiSummary(report: WeeklyReport, prompt: string) {
  const cached = readCache(report.start);
  if (cached) return cached;
  const rows = await reviewTable.list({ kind: "week", period_start: report.start }).catch(() => [] as ReviewRecord[]);
  const existing = rows[0];
  const stored = (existing?.metrics as { report?: { text?: string } } | undefined)?.report?.text;
  if (stored) {
    writeCache(report.start, stored);
    return stored;
  }
  if (window.sessionStorage.getItem(AI_OFF_KEY)) return null;

  try {
    const result = await callAssistant("report", [{ role: "user", content: `지난주 기록을 세 줄로 정리해 주세요.\n\n${prompt}` }]);
    const text = extractText(result.content);
    if (!text || result.stop_reason === "refusal") return null;
    writeCache(report.start, text);
    const base: ReviewRecord = existing ?? { id: `review-${report.start}`, kind: "week", periodStart: report.start, periodEnd: report.end, title: "", content: "", metrics: {} };
    await saveReview({ ...base, metrics: { ...(base.metrics ?? {}), report: { text, generatedAt: new Date().toISOString() } } }).catch(() => undefined);
    return text;
  } catch (error) {
    if (error instanceof AssistantError && (error.status === 503 || error.status === 403)) window.sessionStorage.setItem(AI_OFF_KEY, "1");
    return null;
  }
}

/**
 * 지난주 리포트 카드.
 * - placement="day": 오늘 화면, 월~수요일에만, 닫으면 그 주엔 다시 안 뜸
 * - placement="insights": 인사이트 개요에 항상(기록이 충분할 때)
 */
export function WeeklyReportCard({ date, placement }: { date?: string; placement: "day" | "insights" }) {
  const today = formatDateKey(new Date());
  const weekStart = addDays(getWeekStart(today), -7);
  const weekday = new Date(`${today}T00:00:00`).getDay();
  const isDayVisible = placement === "insights" || (date === today && weekday >= 1 && weekday <= 3);

  const { context, isLoading } = useInsightSources();
  const report = useMemo(() => (isLoading ? null : buildWeeklyReport(context, weekStart)), [context, isLoading, weekStart]);
  const [isOpen, setIsOpen] = useState(placement === "insights");
  const [isDismissed, setIsDismissed] = useState(true);
  const [aiText, setAiText] = useState<string | null>(null);
  const [isAiLoading, setIsAiLoading] = useState(false);

  useEffect(() => {
    setIsDismissed(placement === "day" && window.localStorage.getItem(DISMISSED_KEY) === weekStart);
  }, [placement, weekStart]);

  const shouldShow = isDayVisible && !isDismissed && report?.isEnough;

  useEffect(() => {
    if (!shouldShow || !report) return;
    let alive = true;
    const cached = readCache(report.start);
    if (cached) {
      setAiText(cached);
      return;
    }
    setIsAiLoading(true);
    const key = report.start;
    if (!pending.has(key)) pending.set(key, loadAiSummary(report, buildReportPrompt(report, context)));
    pending.get(key)!.then((text) => { if (alive) setAiText(text); }).finally(() => { if (alive) setIsAiLoading(false); });
    return () => { alive = false; };
  }, [shouldShow, report?.start]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!shouldShow || !report) return null;

  const dismiss = () => {
    window.localStorage.setItem(DISMISSED_KEY, weekStart);
    setIsDismissed(true);
  };
  const range = `${Number(report.start.slice(5, 7))}/${Number(report.start.slice(8))} – ${Number(report.end.slice(5, 7))}/${Number(report.end.slice(8))}`;
  const firstLine = aiText?.split("\n").map((line) => line.replace(/^\s*[-*•]\s*/, "").replace(/\[\[(\d{4}-\d{2}-\d{2})\]\]/g, "").trim()).find(Boolean);
  const preview = firstLine ?? report.changes[0]?.text ?? report.stats.slice(1, 3).map((stat) => `${stat.label} ${stat.value}`).join(" · ");

  return (
    <section className="os-card weekly-report" aria-label="지난주 리포트">
      <div className="weekly-report__head">
        <button aria-expanded={isOpen} className="weekly-report__toggle" onClick={() => setIsOpen((current) => !current)} type="button">
          <Sparkles aria-hidden className="weekly-report__icon" size={17} />
          <span>
            <strong>지난주 리포트 <small>{range}</small></strong>
            {!isOpen ? <small className="weekly-report__preview">{preview}</small> : null}
          </span>
          <ChevronDown aria-hidden className={isOpen ? "weekly-report__chevron weekly-report__chevron--open" : "weekly-report__chevron"} size={15} />
        </button>
        {placement === "day" ? <button aria-label="이번 주에는 그만 보기" className="os-icon-btn" onClick={dismiss} title="이번 주에는 그만 보기" type="button"><X aria-hidden size={15} /></button> : null}
      </div>

      {isOpen ? (
        <div className="weekly-report__body">
          {aiText ? <RichAnswer className="weekly-report__ai" text={aiText} /> : isAiLoading ? <p className="os-muted weekly-report__ai-loading">세 줄로 정리하는 중…</p> : null}

          <div className="weekly-report__stats">
            {report.stats.map((stat) => (
              <span key={stat.label}><small>{stat.label}</small><b>{stat.value}</b>{stat.note ? <em>{stat.note}</em> : null}</span>
            ))}
          </div>

          {report.changes.length ? (
            <ul className="weekly-report__changes">
              {report.changes.map((change) => (
                <li className={`weekly-report__change weekly-report__change--${change.tone}`} key={change.text}>
                  {change.tone === "up" ? <ArrowUpRight aria-hidden size={14} /> : change.tone === "down" ? <ArrowDownRight aria-hidden size={14} /> : <Minus aria-hidden size={14} />}
                  {change.text}
                </li>
              ))}
            </ul>
          ) : null}

          {report.moments.length ? (
            <div className="weekly-report__moments">
              <small className="os-muted">기억할 순간</small>
              {report.moments.map((moment) => (
                <Link className="weekly-report__moment" href={`/m/day?date=${moment.date}`} key={`${moment.date}-${moment.text}`}>
                  <b>{`${Number(moment.date.slice(5, 7))}/${Number(moment.date.slice(8))}`}</b>
                  <span>{moment.text}</span>
                </Link>
              ))}
            </div>
          ) : null}

          {report.people.length ? <p className="os-muted weekly-report__people">자주 함께한 사람 · {report.people.join(", ")}</p> : null}

          <div className="weekly-report__actions">
            <Link className="os-btn" href="/m/insights?view=review&period=lastWeek"><NotebookPen aria-hidden size={14} /> 회고로 남기기</Link>
            <Link className="os-btn os-btn--ghost" href="/m/insights?view=ask">더 물어보기</Link>
          </div>
        </div>
      ) : null}
    </section>
  );
}
