"use client";

import { useEffect, useMemo, useState } from "react";
import { Pencil, Target } from "lucide-react";
import { showErrorToast, showToast } from "@/components/ui/Toast";
import { formatDateKey } from "@/features/calendar/dateUtils";
import { goalTable, saveGoal } from "@/features/data/goals/api";
import { GOAL_DEFINITIONS, evaluateGoal, goalPeriodRange, type GoalProgress } from "@/features/goals/goalLogic";
import { buildDailyMetrics, summarizePeriod } from "@/features/insights/dailyMetrics";
import type { ToolContext } from "@/features/insights/aiClient";
import type { GoalMetric, GoalRecord } from "@/types/domain";

const STATE_LABEL: Record<GoalProgress["state"], string> = { done: "달성", onTrack: "순조로움", behind: "조금 부족", over: "초과" };

/**
 * 목표 카드: 이번 주·이번 달 목표와 진행 상황. 기간 선택과 상관없이 항상 "지금"을 본다.
 * 목표가 없으면 한 줄 안내와 '정하기' 버튼만 보인다.
 */
export function GoalsCard({ context }: { context: ToolContext }) {
  const [goals, setGoals] = useState<GoalRecord[]>(() => goalTable.peek() ?? []);
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState<Record<GoalMetric, string>>({ workouts: "", tasks: "", sleep: "", spend: "" });
  const [isSaving, setIsSaving] = useState(false);
  const today = formatDateKey(new Date());

  useEffect(() => {
    let alive = true;
    goalTable.list().then((rows) => { if (alive) setGoals(rows); }).catch((error) => console.error("Failed to load goals", error));
    return () => { alive = false; };
  }, []);

  const summaries = useMemo(() => {
    const result = {} as Record<GoalRecord["period"], { summary: ReturnType<typeof summarizePeriod>; elapsed: number }>;
    for (const period of ["week", "month"] as const) {
      const range = goalPeriodRange(period, today);
      const total = daysBetween(range.start, range.fullEnd) + 1;
      result[period] = { summary: summarizePeriod(buildDailyMetrics(context, range.start, range.end)), elapsed: (daysBetween(range.start, range.end) + 1) / total };
    }
    return result;
  }, [context, today]);

  const progress = goals
    .filter((goal) => goal.isActive)
    .map((goal) => evaluateGoal(goal, summaries[goal.period].summary, summaries[goal.period].elapsed))
    .filter((item): item is GoalProgress => Boolean(item))
    .sort((a, b) => GOAL_DEFINITIONS.findIndex((d) => d.metric === a.goal.metric) - GOAL_DEFINITIONS.findIndex((d) => d.metric === b.goal.metric));

  const startEditing = () => {
    const next = { workouts: "", tasks: "", sleep: "", spend: "" } as Record<GoalMetric, string>;
    for (const goal of goals) if (goal.isActive) next[goal.metric] = String(goal.target);
    setDraft(next);
    setIsEditing(true);
  };

  const save = async () => {
    setIsSaving(true);
    try {
      const saved: GoalRecord[] = [];
      for (const definition of GOAL_DEFINITIONS) {
        const raw = draft[definition.metric].replace(/[^\d.]/g, "");
        const target = Number(raw);
        const existing = goals.find((goal) => goal.metric === definition.metric);
        const isActive = Boolean(raw) && target > 0;
        if (!isActive && !existing) continue;
        // 지운 목표는 삭제하지 않고 꺼 둔다(다시 켜면 이전 값이 남아 있다).
        const record = await saveGoal({ id: existing?.id ?? `goal-${definition.metric}`, metric: definition.metric, period: definition.period, target: isActive ? target : existing?.target ?? 0, isActive });
        if (record) saved.push(record);
      }
      setGoals((current) => [...current.filter((goal) => !saved.some((item) => item.metric === goal.metric)), ...saved]);
      setIsEditing(false);
      showToast("목표를 저장했어요.");
    } catch (error) {
      showErrorToast(error, "목표를 저장하지 못했어요. supabase/patch.sql이 적용됐는지 확인해 주세요.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section className="os-card goals-card" aria-label="목표">
      <div className="os-card__head">
        <strong><Target aria-hidden size={15} /> 목표</strong>
        {!isEditing ? (
          <button className="os-text-btn" onClick={startEditing} type="button">{progress.length ? <><Pencil aria-hidden size={13} /> 바꾸기</> : "정하기"}</button>
        ) : null}
      </div>

      {isEditing ? (
        <div className="goals-editor">
          {GOAL_DEFINITIONS.map((definition) => (
            <label className="goals-editor__row" key={definition.metric}>
              <span>{definition.period === "week" ? "주" : "월"} {definition.label}{definition.direction === "atMost" ? " (최대)" : ""}</span>
              <span className="goals-editor__input">
                <input inputMode="decimal" onChange={(event) => setDraft((current) => ({ ...current, [definition.metric]: event.target.value }))} placeholder={definition.placeholder} value={draft[definition.metric]} />
                <small>{definition.unit}</small>
              </span>
            </label>
          ))}
          <p className="os-hint">비워 두면 그 목표는 꺼져요.</p>
          <div className="os-action-row">
            <button className="os-btn os-btn--ghost" onClick={() => setIsEditing(false)} type="button">취소</button>
            <button className="os-btn os-btn--primary" disabled={isSaving} onClick={() => void save()} type="button">{isSaving ? "저장 중" : "저장"}</button>
          </div>
        </div>
      ) : progress.length ? (
        <ul className="goal-list">
          {progress.map((item) => (
            <li className={`goal goal--${item.state}`} key={item.goal.metric}>
              <div className="goal__line">
                <strong>{item.goal.period === "week" ? "이번 주" : "이번 달"} {item.definition.label}</strong>
                <span><em>{STATE_LABEL[item.state]}</em> {item.text}</span>
              </div>
              <span className="goal__bar"><span style={{ width: `${Math.max(item.ratio * 100, 3)}%` }} /></span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="os-hint goals-card__empty">주 3회 운동, 월 예산처럼 목표를 정하면 진행 상황을 여기서 보여 드려요.</p>
      )}
    </section>
  );
}

function daysBetween(start: string, end: string) {
  return Math.round((new Date(`${end}T00:00:00`).getTime() - new Date(`${start}T00:00:00`).getTime()) / 86_400_000);
}
