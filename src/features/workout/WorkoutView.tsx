"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronRight, Dumbbell, Play, Plus, Repeat, Trash2, Trophy } from "lucide-react";
import { Metric } from "@/components/ui/Metric";
import { MiniChart } from "@/components/ui/MiniChart";
import { SkeletonRows } from "@/components/ui/Skeleton";
import { showErrorToast, showToast } from "@/components/ui/Toast";
import { confirmAction } from "@/lib/actionGuards";
import { formatDateKey, getRoundedCurrentTime } from "@/features/calendar/dateUtils";
import { replaceSessionSets, workoutSetTable, workoutTemplateTable } from "@/features/data/workouts/api";
import { useRecordsDataState } from "@/features/records/state/useRecordsDataState";
import { WORKOUT_TYPE_LABELS, isDistanceType } from "@/features/workout/workoutLabels";
import { addDays, buildExerciseHistory, findPersonalRecords, formatPace, getWeekStart, sessionDurationMinutes, sessionVolume } from "@/features/workout/workoutMetrics";
import { WorkoutSessionEditor, newSet, tempId, type SessionDraft } from "@/features/workout/WorkoutSessionEditor";
import type { WorkoutSession, WorkoutSetRecord, WorkoutTemplateRecord } from "@/types/domain";

type Tab = "log" | "routines" | "progress";

export function WorkoutView() {
  const { data, isLoading, mutations } = useRecordsDataState();
  const [sets, setSets] = useState<WorkoutSetRecord[]>([]);
  const [templates, setTemplates] = useState<WorkoutTemplateRecord[]>([]);
  const [tab, setTab] = useState<Tab>("log");
  const [editing, setEditing] = useState<SessionDraft | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const loadExtras = useCallback(async () => {
    try {
      const [nextSets, nextTemplates] = await Promise.all([workoutSetTable.list(), workoutTemplateTable.list()]);
      setSets(nextSets);
      setTemplates(nextTemplates);
    } catch (error) {
      console.error("Failed to load workout extras", error);
    }
  }, []);

  useEffect(() => { void loadExtras(); }, [loadExtras]);

  const sessions = useMemo(() => [...data.workouts].sort((a, b) => b.date.localeCompare(a.date) || (b.startTime ?? "").localeCompare(a.startTime ?? "")), [data.workouts]);
  const setsBySession = useMemo(() => {
    const map = new Map<string, WorkoutSetRecord[]>();
    for (const set of sets) map.set(set.sessionId, [...(map.get(set.sessionId) ?? []), set]);
    return map;
  }, [sets]);
  const exerciseNames = useMemo(() => [...new Set(sets.map((set) => set.exerciseName))].sort((a, b) => a.localeCompare(b, "ko")), [sets]);
  const lastSetsByExercise = useMemo(() => {
    const map = new Map<string, WorkoutSetRecord[]>();
    for (const session of sessions) {
      for (const set of setsBySession.get(session.id) ?? []) {
        if (map.has(set.exerciseName) && map.get(set.exerciseName)?.[0]?.sessionId !== session.id) continue;
        map.set(set.exerciseName, [...(map.get(set.exerciseName) ?? []), set]);
      }
    }
    return map;
  }, [sessions, setsBySession]);

  const startNew = (template?: WorkoutTemplateRecord) => {
    const id = `workout-${Date.now()}`;
    const session: WorkoutSession = {
      id,
      date: formatDateKey(new Date()),
      type: template?.workoutType ?? "weight",
      condition: "normal",
      startTime: getRoundedCurrentTime(),
      isAllDay: false,
      durationMinutes: 60,
      durationSeconds: 3600,
      title: template?.name,
      templateId: template?.id,
    };
    const seeded = (template?.items ?? []).flatMap((item) => Array.from({ length: Math.max(item.sets, 1) }, () => ({ ...newSet(id, item.exerciseName), reps: item.reps, weightKg: item.weightKg })));
    setEditing({ session, sets: seeded });
  };

  const repeatSession = (source: WorkoutSession) => {
    const id = `workout-${Date.now()}`;
    setEditing({
      session: { ...source, id, date: formatDateKey(new Date()), startTime: getRoundedCurrentTime(), memo: undefined },
      sets: (setsBySession.get(source.id) ?? []).map((set) => ({ ...set, id: tempId(), sessionId: id })),
    });
  };

  const save = async ({ session, sets: nextSets }: SessionDraft) => {
    setIsSaving(true);
    try {
      const isNew = session.id.startsWith("workout-");
      const saved = isNew ? await mutations.createWorkout(session) : await mutations.updateWorkout(session);
      if (!saved) {
        showToast({ message: "오프라인이라 운동은 대기열에 넣었어요. 세트는 온라인에서 다시 저장해 주세요.", tone: "info" });
        setEditing(null);
        return;
      }
      if (nextSets.length > 0 || !isNew) await replaceSessionSets(saved.id, nextSets);
      await loadExtras();
      const prs = findPersonalRecords(saved.id, await workoutSetTable.list(), [...data.workouts.filter((item) => item.id !== saved.id), saved]);
      showToast(prs.length ? `저장했어요. 🏆 개인 기록 갱신: ${prs.join(", ")}` : "운동을 저장했어요.");
      setEditing(null);
    } catch (error) {
      showErrorToast(error);
    } finally {
      setIsSaving(false);
    }
  };

  const remove = async (session: WorkoutSession) => {
    if (!confirmAction("이 운동 기록과 세트를 삭제할까요?")) return;
    try {
      await mutations.deleteWorkout(session.id);
      setSets((current) => current.filter((set) => set.sessionId !== session.id));
      setEditing(null);
      showToast("운동을 삭제했어요.");
    } catch (error) {
      showErrorToast(error, "삭제하지 못했어요.");
    }
  };

  const saveTemplate = async (template: Omit<WorkoutTemplateRecord, "id">) => {
    try {
      const saved = await workoutTemplateTable.create({ ...template, id: tempId() });
      if (saved) setTemplates((current) => [saved, ...current]);
      showToast(`루틴 "${template.name}"을(를) 저장했어요.`);
    } catch (error) {
      showErrorToast(error, "루틴을 저장하지 못했어요. DB 갱신(supabase/patch.sql)이 적용됐는지 확인해 주세요.");
    }
  };

  if (editing) {
    const existing = data.workouts.find((item) => item.id === editing.session.id);
    return (
      <div className="life-page">
        <WorkoutSessionEditor
          draft={editing}
          exerciseNames={exerciseNames}
          isSaving={isSaving}
          key={editing.session.id}
          lastSetsByExercise={lastSetsByExercise}
          onCancel={() => setEditing(null)}
          onDelete={existing ? () => void remove(existing) : undefined}
          onSave={(draft) => void save(draft)}
          onSaveTemplate={(template) => void saveTemplate(template)}
        />
      </div>
    );
  }

  return (
    <div className="life-page">
      <div className="os-page">
        <WeekSummary sessions={sessions} setsBySession={setsBySession} />

        <div className="os-seg os-seg--wide" role="tablist" aria-label="운동 보기">
          {([["log", "기록"], ["routines", "루틴"], ["progress", "추이"]] as const).map(([key, label]) => (
            <button aria-selected={tab === key} className={tab === key ? "os-seg__item os-seg__item--active" : "os-seg__item"} key={key} onClick={() => setTab(key)} role="tab" type="button">{label}</button>
          ))}
        </div>

        {tab === "log" ? (
          <>
            <section className="os-card workout-start">
              <button className="workout-start__primary" onClick={() => startNew()} type="button">
                <span className="workout-start__icon"><Plus aria-hidden size={18} /></span>
                <span><strong>운동 시작</strong><small>종목·세트를 하나씩 추가하며 기록</small></span>
              </button>
              {templates.length || sessions[0] ? (
                <div className="workout-start__quick" aria-label="빠른 시작">
                  {sessions[0] ? (
                    <button className="workout-start__chip" onClick={() => repeatSession(sessions[0])} type="button">
                      <Repeat aria-hidden size={14} />
                      <span><b>지난 운동 반복</b><small>{sessions[0].title || WORKOUT_TYPE_LABELS[sessions[0].type]} · {Number(sessions[0].date.slice(5, 7))}/{Number(sessions[0].date.slice(8))}</small></span>
                    </button>
                  ) : null}
                  {templates.slice(0, 6).map((template) => (
                    <button className="workout-start__chip" key={template.id} onClick={() => startNew(template)} type="button">
                      <Play aria-hidden size={14} />
                      <span><b>{template.name}</b><small>{template.items.length}종목 · 루틴</small></span>
                    </button>
                  ))}
                </div>
              ) : null}
            </section>
            {isLoading && sessions.length === 0 ? <SkeletonRows count={4} tall /> : null}
            {!isLoading && sessions.length === 0 ? <EmptyState text="첫 운동을 기록해 보세요. 세트를 남기면 추정 1RM과 볼륨 추이가 자동으로 쌓입니다." /> : null}
            {groupByMonth(sessions.slice(0, 80)).map((group) => {
              const minutes = group.items.reduce((sum, session) => sum + sessionDurationMinutes(session), 0);
              const km = group.items.reduce((sum, session) => sum + (session.distanceKm ?? 0), 0);
              return (
                <section className="workout-month" key={group.key}>
                  <div className="workout-month__head">
                    <strong>{group.label}</strong>
                    <span className="os-muted">{[`${group.items.length}회`, minutes >= 60 ? `${Math.floor(minutes / 60)}시간 ${minutes % 60}분` : `${minutes}분`, km ? `${km.toFixed(1)}km` : ""].filter(Boolean).join(" · ")}</span>
                  </div>
                  <ul className="os-list">
                    {group.items.map((session) => {
                      const sessionSets = setsBySession.get(session.id) ?? [];
                      const exercises = [...new Set(sessionSets.map((set) => set.exerciseName))];
                      const prs = sessionSets.length ? findPersonalRecords(session.id, sets, sessions) : [];
                      return (
                        <li key={session.id}>
                          <button className="os-row" onClick={() => setEditing({ session, sets: sessionSets })} type="button">
                            <span className="os-date-block"><b>{Number(session.date.slice(8))}</b><small>{["일", "월", "화", "수", "목", "금", "토"][new Date(`${session.date}T00:00:00`).getDay()]}요일</small></span>
                            <span className="os-row__main">
                              <strong>{session.title || WORKOUT_TYPE_LABELS[session.type]}{prs.length ? <Trophy aria-label="개인 기록" className="os-pr" size={13} /> : null}</strong>
                              <small>
                                {[session.title ? WORKOUT_TYPE_LABELS[session.type] : "", `${sessionDurationMinutes(session)}분`, session.distanceKm ? `${session.distanceKm}km` : "", isDistanceType(session.type) ? formatPace(session) ?? "" : "", sessionSets.length ? `${sessionSets.filter((set) => !set.isWarmup).length}세트 · ${sessionVolume(sessionSets).toLocaleString("ko-KR")}kg` : "", exercises.slice(0, 3).join(", ")].filter(Boolean).join(" · ")}
                              </small>
                            </span>
                            <ChevronRight aria-hidden className="os-row__chevron" size={16} />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
          </>
        ) : null}

        {tab === "routines" ? (
          <RoutineList
            onDelete={async (template) => {
              if (!confirmAction(`"${template.name}" 루틴을 삭제할까요?`)) return;
              await workoutTemplateTable.remove(template.id);
              setTemplates((current) => current.filter((item) => item.id !== template.id));
            }}
            onStart={startNew}
            templates={templates}
          />
        ) : null}

        {tab === "progress" ? <ProgressPanel exerciseNames={exerciseNames} sessions={sessions} sets={sets} /> : null}
      </div>
    </div>
  );
}

function WeekSummary({ sessions, setsBySession }: { sessions: WorkoutSession[]; setsBySession: Map<string, WorkoutSetRecord[]> }) {
  const today = formatDateKey(new Date());
  const weekStart = getWeekStart(today);
  const thisWeek = sessions.filter((session) => session.date >= weekStart && session.date <= today);
  const minutes = thisWeek.reduce((sum, session) => sum + sessionDurationMinutes(session), 0);
  const volume = thisWeek.reduce((sum, session) => sum + sessionVolume(setsBySession.get(session.id) ?? []), 0);
  const distance = thisWeek.reduce((sum, session) => sum + (session.distanceKm ?? 0), 0);
  const streak = computeWeekStreak(sessions, weekStart);
  // 한 번도 쓰지 않은 지표(예: 러닝만 하는 사람의 볼륨)는 0으로 채우지 않고 숨긴다.
  const everLifted = sessions.some((session) => (setsBySession.get(session.id) ?? []).some((set) => set.weightKg));
  const everDistance = sessions.some((session) => session.distanceKm);
  const days = Array.from({ length: 7 }, (_, index) => addDays(weekStart, index));

  return (
    <section className="os-card week-summary" aria-label="이번 주 운동 요약">
      <div className="os-card__head">
        <strong>이번 주</strong>
        {streak > 0 ? <span className="os-badge">{streak}주 연속</span> : <span className="os-muted">이번 주 첫 운동을 기록해 보세요</span>}
      </div>
      <div className="week-summary__days" aria-label="요일별 운동 여부">
        {days.map((date) => {
          const count = sessions.filter((session) => session.date === date).length;
          const weekday = ["일", "월", "화", "수", "목", "금", "토"][new Date(`${date}T00:00:00`).getDay()];
          const className = ["week-summary__day", count ? "week-summary__day--done" : "", date === today ? "week-summary__day--today" : "", date > today ? "week-summary__day--future" : ""].filter(Boolean).join(" ");
          return <span className={className} key={date} title={`${date}${count ? ` · ${count}회` : ""}`}><i aria-hidden />{weekday}</span>;
        })}
      </div>
      <div className="os-metrics">
        <Metric label="횟수" value={`${thisWeek.length}`} unit="회" />
        <Metric label="시간" value={minutes >= 60 ? `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}` : `${minutes}`} unit={minutes >= 60 ? "" : "분"} />
        {everLifted ? <Metric label="볼륨" value={Math.round(volume).toLocaleString("ko-KR")} unit="kg" /> : null}
        {everDistance ? <Metric label="거리" value={distance.toFixed(1)} unit="km" /> : null}
      </div>
    </section>
  );
}

function groupByMonth(sessions: WorkoutSession[]) {
  const groups: Array<{ key: string; label: string; items: WorkoutSession[] }> = [];
  const thisYear = String(new Date().getFullYear());
  for (const session of sessions) {
    const key = session.date.slice(0, 7);
    let group = groups[groups.length - 1];
    if (!group || group.key !== key) {
      const [year, month] = key.split("-");
      group = { key, label: year === thisYear ? `${Number(month)}월` : `${year}년 ${Number(month)}월`, items: [] };
      groups.push(group);
    }
    group.items.push(session);
  }
  return groups;
}

function computeWeekStreak(sessions: WorkoutSession[], currentWeekStart: string) {
  const weeks = new Set(sessions.map((session) => getWeekStart(session.date)));
  let cursor = weeks.has(currentWeekStart) ? currentWeekStart : addDays(currentWeekStart, -7);
  let streak = 0;
  while (weeks.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -7);
  }
  return streak;
}

function RoutineList({ onDelete, onStart, templates }: { onDelete: (template: WorkoutTemplateRecord) => void; onStart: (template: WorkoutTemplateRecord) => void; templates: WorkoutTemplateRecord[] }) {
  if (templates.length === 0) return <EmptyState text="운동을 기록한 뒤 편집 화면에서 '이 구성을 루틴으로 저장'을 누르면 루틴이 생깁니다." />;
  return (
    <ul className="os-list">
      {templates.map((template) => (
        <li className="os-card routine-card" key={template.id}>
          <div className="os-card__head">
            <strong>{template.name}</strong>
            <span className="os-chip">{WORKOUT_TYPE_LABELS[template.workoutType]}</span>
          </div>
          <ul className="routine-card__items">
            {template.items.map((item) => <li key={item.exerciseName}>{item.exerciseName} <span className="os-muted">{item.sets}세트{item.reps ? ` × ${item.reps}회` : ""}{item.weightKg ? ` @ ${item.weightKg}kg` : ""}</span></li>)}
          </ul>
          <div className="os-action-row">
            <button className="os-btn os-btn--primary" onClick={() => onStart(template)} type="button"><Play aria-hidden size={13} /> 시작</button>
            <button aria-label="루틴 삭제" className="os-icon-btn os-icon-btn--danger" onClick={() => onDelete(template)} type="button"><Trash2 aria-hidden size={15} /></button>
          </div>
        </li>
      ))}
    </ul>
  );
}

function ProgressPanel({ exerciseNames, sessions, sets }: { exerciseNames: string[]; sessions: WorkoutSession[]; sets: WorkoutSetRecord[] }) {
  const [exercise, setExercise] = useState(exerciseNames[0] ?? "");
  const activeExercise = exerciseNames.includes(exercise) ? exercise : exerciseNames[0] ?? "";
  const history = useMemo(() => (activeExercise ? buildExerciseHistory(activeExercise, sets, sessions) : []), [activeExercise, sessions, sets]);
  const runs = useMemo(() => [...sessions].filter((session) => session.type === "running" && session.distanceKm).reverse().slice(-20), [sessions]);

  const weekly = useMemo(() => {
    const today = formatDateKey(new Date());
    const start = getWeekStart(today);
    return Array.from({ length: 12 }, (_, index) => {
      const weekStart = addDays(start, (index - 11) * 7);
      const weekEnd = addDays(weekStart, 6);
      const items = sessions.filter((session) => session.date >= weekStart && session.date <= weekEnd);
      return { label: weekStart.slice(5).replace("-", "/"), value: items.reduce((sum, session) => sum + sessionDurationMinutes(session), 0), detail: `${weekStart} 주 · ${items.length}회` };
    });
  }, [sessions]);

  return (
    <div className="os-stack">
      <section className="os-card">
        <div className="os-card__head"><strong>주간 운동 시간</strong><span className="os-muted">최근 12주 · 분</span></div>
        <MiniChart ariaLabel="최근 12주 주간 운동 시간" formatValue={(value) => `${value}분`} points={weekly} />
      </section>

      <section className="os-card">
        <div className="os-card__head">
          <strong>종목별 추정 1RM</strong>
          {exerciseNames.length ? (
            <select aria-label="종목 선택" onChange={(event) => setExercise(event.target.value)} value={activeExercise}>
              {exerciseNames.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          ) : null}
        </div>
        {exerciseNames.length === 0 ? <p className="os-muted">세트를 기록하면 종목별 추이가 보입니다.</p> : (
          <>
            <MiniChart ariaLabel={`${activeExercise} 추정 1RM 추이`} formatValue={(value) => `${value}kg`} kind="line" points={history.filter((point) => point.bestOneRepMax).map((point) => ({ label: point.date.slice(5).replace("-", "/"), value: point.bestOneRepMax ?? 0, detail: `${point.date} · 최고 ${point.topWeight ?? 0}kg` }))} />
            <MiniChart ariaLabel={`${activeExercise} 세션 볼륨`} formatValue={(value) => `${value.toLocaleString("ko-KR")}kg`} points={history.map((point) => ({ label: point.date.slice(5).replace("-", "/"), value: point.volume, detail: `${point.date} · ${point.totalReps}회` }))} />
          </>
        )}
      </section>

      <section className="os-card">
        <div className="os-card__head"><strong>러닝 페이스</strong><span className="os-muted">초/km · 낮을수록 빠름</span></div>
        <MiniChart
          ariaLabel="러닝 페이스 추이"
          formatValue={(value) => `${Math.floor(value / 60)}'${String(Math.round(value % 60)).padStart(2, "0")}"`}
          kind="line"
          points={runs.map((run) => ({ label: run.date.slice(5).replace("-", "/"), value: Math.round((run.durationSeconds ?? run.durationMinutes * 60) / (run.distanceKm ?? 1)), detail: `${run.date} · ${run.distanceKm}km` }))}
        />
      </section>
    </div>
  );
}

function EmptyState({ text }: { text: string }) {
  return <div className="os-empty"><Dumbbell aria-hidden size={22} /><p>{text}</p></div>;
}
