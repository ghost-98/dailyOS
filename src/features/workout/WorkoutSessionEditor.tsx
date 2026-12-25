"use client";

import { useMemo, useState } from "react";
import { ArrowLeft, Copy, Plus, Save, Trash2 } from "lucide-react";
import { ScaleInput } from "@/components/ui/ScaleInput";
import { WORKOUT_KINDS, WORKOUT_TYPE_LABELS, isDistanceType, workoutKind, type WorkoutKind } from "@/features/workout/workoutLabels";
import { detectWorkoutType } from "@/features/links/recordLinks";
import { describePerformance, estimateOneRepMax, exerciseKey, formatPace, lastPerformance, sessionVolume, type ExercisePerformance } from "@/features/workout/workoutMetrics";
import { formatShortDate } from "@/features/calendar/dateUtils";
import type { WorkoutCondition, WorkoutSession, WorkoutSetRecord, WorkoutTemplateRecord } from "@/types/domain";

export type SessionDraft = { session: WorkoutSession; sets: WorkoutSetRecord[] };

type Props = {
  draft: SessionDraft;
  exerciseNames: string[];
  isSaving: boolean;
  /** 종목별 최근 기록. 지난 무게를 채우고 "지난번" 안내를 보여 준다. */
  recentPerformances: Map<string, ExercisePerformance[]>;
  onCancel: () => void;
  onDelete?: () => void;
  onSave: (draft: SessionDraft) => void;
  onSaveTemplate: (template: Omit<WorkoutTemplateRecord, "id">) => void;
};

const CONDITIONS: Array<{ key: WorkoutCondition; label: string }> = [
  { key: "good", label: "좋음" },
  { key: "normal", label: "보통" },
  { key: "low", label: "낮음" },
];

export function WorkoutSessionEditor({ draft, exerciseNames, isSaving, recentPerformances, onCancel, onDelete, onSave, onSaveTemplate }: Props) {
  const [session, setSession] = useState(draft.session);
  const [sets, setSets] = useState(draft.sets);
  const [newExercise, setNewExercise] = useState("");
  // 자주 안 쓰는 항목은 접어 둔다. 이미 값이 있으면 펼친 채로 시작한다.
  const [showMore, setShowMore] = useState(() => Boolean(draft.session.title || draft.session.avgHeartRate || draft.session.calories || draft.session.rpe || draft.session.memo || draft.session.condition !== "normal"));
  const kind = workoutKind(session.type);
  const isStrength = kind === "weight" || kind === "bodyweight";
  // 기타 중에서도 예전 거리 유형(자전거·수영·등산)이나 거리가 이미 있으면 거리 칸을 보여 준다.
  const isDistance = kind === "running" || (kind === "etc" && (isDistanceType(session.type) || Boolean(session.distanceKm)));
  const chooseKind = (next: WorkoutKind) => {
    if (next === kind) return;
    patchSession({ type: next });
  };

  const groups = useMemo(() => {
    const order: string[] = [];
    for (const set of sets) if (!order.includes(set.exerciseName)) order.push(set.exerciseName);
    return order.map((name) => ({ name, sets: sets.filter((set) => set.exerciseName === name) }));
  }, [sets]);

  const patchSession = (patch: Partial<WorkoutSession>) => setSession((current) => ({ ...current, ...patch }));
  const durationMinutes = Math.round((session.durationSeconds ?? session.durationMinutes * 60) / 60);

  const addExercise = (name: string) => {
    const typed = name.trim();
    if (!typed) return;
    // 지난번 같은 종목 기록이 있으면 그대로 불러와 "지난번보다 조금 더"를 쉽게 만든다.
    // 띄어쓰기만 다른 이름은 예전에 쓰던 이름으로 맞춰 기록이 한 종목으로 이어지게 한다.
    const previous = lastPerformance(recentPerformances, typed, session.id);
    const trimmed = previous?.sets[0]?.exerciseName ?? exerciseNames.find((item) => exerciseKey(item) === exerciseKey(typed)) ?? typed;
    const existing = groups.find((group) => exerciseKey(group.name) === exerciseKey(trimmed));
    if (existing) {
      addSet(existing.name);
      setNewExercise("");
      return;
    }
    const seed = previous?.sets.length
      ? previous.sets.map((set) => ({ ...set, id: tempId(), sessionId: session.id, rpe: undefined }))
      : [newSet(session.id, trimmed)];
    setSets((current) => [...current, ...seed]);
    setNewExercise("");
  };

  const addSet = (name: string) => {
    setSets((current) => {
      const last = [...current].reverse().find((set) => set.exerciseName === name);
      const next = last ? { ...last, id: tempId(), isWarmup: false } : newSet(session.id, name);
      const index = current.lastIndexOf(last as WorkoutSetRecord);
      return index >= 0 ? [...current.slice(0, index + 1), next, ...current.slice(index + 1)] : [...current, next];
    });
  };

  /** 지난번보다 조금 더: 본 세트 전부에 무게(+2.5kg) 또는 횟수(+1회)를 더한다. */
  const progress = (name: string, field: "weightKg" | "reps") => setSets((current) => current.map((set) => {
    if (set.exerciseName !== name || set.isWarmup) return set;
    if (field === "weightKg") return set.weightKg ? { ...set, weightKg: Math.round((set.weightKg + 2.5) * 10) / 10 } : set;
    return { ...set, reps: (set.reps ?? 0) + 1 };
  }));

  const patchSet = (id: string, patch: Partial<WorkoutSetRecord>) => setSets((current) => current.map((set) => (set.id === id ? { ...set, ...patch } : set)));
  const removeSet = (id: string) => setSets((current) => current.filter((set) => set.id !== id));

  const submit = () => {
    const cleanSets = sets.filter((set) => set.exerciseName.trim() && (set.reps || set.weightKg || set.durationSeconds || set.distanceKm));
    // 기타는 적은 이름으로 세부 유형(자전거·수영·테니스 등)을 추정해 둔다. 화면에서는 계속 '기타'로 묶인다.
    const detected = kind === "etc" && session.type === "etc" && session.title ? detectWorkoutType(session.title) : undefined;
    const type = detected && workoutKind(detected) === "etc" ? detected : session.type;
    onSave({ session: { ...session, type, durationMinutes: Math.max(durationMinutes, 1) }, sets: cleanSets });
  };

  return (
    <div className="os-page workout-editor">
      <div className="os-toolbar">
        <button className="os-icon-btn" onClick={onCancel} type="button" aria-label="뒤로"><ArrowLeft aria-hidden size={18} /></button>
        <strong>{draft.session.id.startsWith("workout-") ? "새 운동" : "운동 수정"}</strong>
        <span className="os-spacer" />
        {onDelete ? <button className="os-icon-btn os-icon-btn--danger" onClick={onDelete} type="button" aria-label="운동 삭제"><Trash2 aria-hidden size={17} /></button> : null}
        <button className="os-btn os-btn--primary" disabled={isSaving} onClick={submit} type="button"><Save aria-hidden size={15} /> {isSaving ? "저장 중" : "저장"}</button>
      </div>

      <section className="os-card">
        <div className="os-seg" role="radiogroup" aria-label="운동 종류">
          {WORKOUT_KINDS.map((item) => (
            <button aria-checked={kind === item.key} className={kind === item.key ? "os-seg__item os-seg__item--active" : "os-seg__item"} key={item.key} onClick={() => chooseKind(item.key)} role="radio" type="button">{item.label}</button>
          ))}
        </div>
        {kind === "etc" ? (
          <label className="os-field"><span>무엇을 했나요</span><input onChange={(event) => patchSession({ title: event.target.value })} placeholder="예: 테니스, 요가, 등산, 자전거" value={session.title ?? ""} /></label>
        ) : null}
        <div className="os-form-grid">
          <label className="os-field"><span>날짜</span><input onChange={(event) => patchSession({ date: event.target.value })} type="date" value={session.date} /></label>
          <label className="os-field"><span>시작</span><input onChange={(event) => patchSession({ startTime: event.target.value || undefined, isAllDay: !event.target.value })} type="time" value={session.startTime ?? ""} /></label>
          <label className="os-field"><span>시간(분)</span><input inputMode="numeric" min={1} onChange={(event) => { const minutes = Number(event.target.value) || 0; patchSession({ durationMinutes: minutes, durationSeconds: minutes * 60 }); }} type="number" value={durationMinutes || ""} /></label>
          {isDistance ? <label className="os-field"><span>거리(km)</span><input inputMode="decimal" onChange={(event) => patchSession({ distanceKm: event.target.value ? Number(event.target.value) : undefined })} step="0.01" type="number" value={session.distanceKm ?? ""} /></label> : null}
        </div>
        {isDistance && formatPace(session) ? <p className="os-muted">평균 페이스 {formatPace(session)}</p> : null}
        <button aria-expanded={showMore} className="os-more-btn os-more-btn--plain" onClick={() => setShowMore((value) => !value)} type="button">
          {showMore ? "간단히" : kind === "etc" ? "컨디션·강도·메모 더 남기기" : "이름·컨디션·강도·메모 더 남기기"}
        </button>
        {showMore ? <>
        <div className="os-form-grid">
          {kind !== "etc" ? <label className="os-field"><span>이름</span><input onChange={(event) => patchSession({ title: event.target.value })} placeholder={`예: ${isStrength ? "하체 데이" : "한강 러닝"}`} value={session.title ?? ""} /></label> : null}
          <label className="os-field"><span>평균 심박</span><input inputMode="numeric" onChange={(event) => patchSession({ avgHeartRate: event.target.value ? Number(event.target.value) : undefined })} type="number" value={session.avgHeartRate ?? ""} /></label>
          <label className="os-field"><span>칼로리</span><input inputMode="numeric" onChange={(event) => patchSession({ calories: event.target.value ? Number(event.target.value) : undefined })} type="number" value={session.calories ?? ""} /></label>
        </div>
        <div className="os-inline-fields">
          <div className="os-field"><span>컨디션</span>
            <div className="os-seg" role="radiogroup" aria-label="컨디션">
              {CONDITIONS.map((item) => <button aria-checked={session.condition === item.key} className={session.condition === item.key ? "os-seg__item os-seg__item--active" : "os-seg__item"} key={item.key} onClick={() => patchSession({ condition: item.key })} role="radio" type="button">{item.label}</button>)}
            </div>
          </div>
          <div className="os-field"><span>강도 RPE (1 쉬움 · 10 한계)</span>
            <ScaleInput ariaLabel="운동 강도" labels={["2", "4", "6", "8", "10"]} onChange={(value) => patchSession({ rpe: value ? value * 2 : undefined })} value={session.rpe ? Math.round(session.rpe / 2) : undefined} />
          </div>
        </div>
        <label className="os-field"><span>메모</span><textarea onChange={(event) => patchSession({ memo: event.target.value || undefined })} placeholder="느낌, 통증, 다음에 바꿀 점" rows={2} value={session.memo ?? ""} /></label>
        </> : null}
      </section>

      {isStrength || groups.length > 0 ? (
        <section className="os-card">
          <div className="os-card__head">
            <strong>종목과 세트</strong>
            <span className="os-muted">{kind === "bodyweight" ? `총 ${sets.filter((set) => !set.isWarmup).reduce((sum, set) => sum + (set.reps ?? 0), 0)}회` : `볼륨 ${sessionVolume(sets).toLocaleString("ko-KR")}kg`}</span>
          </div>
          {groups.map((group) => (
            <div className="workout-exercise" key={group.name}>
              <div className="workout-exercise__head">
                <strong>{group.name}</strong>
                <span className="os-muted">{kind === "bodyweight" ? "" : bestLabel(group.sets)}</span>
              </div>
              <LastTimeHint
                isBodyweight={kind === "bodyweight"}
                onProgress={(field) => progress(group.name, field)}
                previous={lastPerformance(recentPerformances, group.name, session.id)}
                today={session.date}
              />
              <div className={kind === "bodyweight" ? "workout-set-table workout-set-table--reps" : "workout-set-table"} role="table" aria-label={`${group.name} 세트`}>
                <div className="workout-set-row workout-set-row--head" role="row"><span>세트</span>{kind === "bodyweight" ? null : <span>kg</span>}<span>회</span><span /></div>
                {group.sets.map((set, index) => {
                  const hint = lastPerformance(recentPerformances, group.name, session.id)?.sets.filter((item) => !item.isWarmup)[index];
                  return (
                  <div className={set.isWarmup ? "workout-set-row workout-set-row--warmup" : "workout-set-row"} key={set.id} role="row">
                    <span>{index + 1}</span>
                    {kind === "bodyweight" ? null : <input aria-label="무게" inputMode="decimal" onChange={(event) => patchSet(set.id, { weightKg: event.target.value ? Number(event.target.value) : undefined })} placeholder={hint?.weightKg ? String(hint.weightKg) : undefined} step="0.5" type="number" value={set.weightKg ?? ""} />}
                    <input aria-label="횟수" inputMode="numeric" onChange={(event) => patchSet(set.id, { reps: event.target.value ? Number(event.target.value) : undefined })} placeholder={hint?.reps ? String(hint.reps) : undefined} type="number" value={set.reps ?? ""} />
                    <button aria-label="세트 삭제" className="os-icon-btn" onClick={() => removeSet(set.id)} type="button"><Trash2 aria-hidden size={14} /></button>
                  </div>
                  );
                })}
              </div>
              <button className="os-btn os-btn--ghost" onClick={() => addSet(group.name)} type="button"><Copy aria-hidden size={14} /> 세트 추가</button>
            </div>
          ))}
          <div className="workout-add-exercise">
            <input
              aria-label="종목 추가"
              list="workout-exercise-names"
              onChange={(event) => setNewExercise(event.target.value)}
              onKeyDown={(event) => { if (event.key === "Enter" && !event.nativeEvent.isComposing) { event.preventDefault(); addExercise(newExercise); } }}
              placeholder={kind === "bodyweight" ? "종목 이름 (예: 푸시업, 풀업)" : "종목 이름 (예: 스쿼트)"}
              value={newExercise}
            />
            <datalist id="workout-exercise-names">{exerciseNames.map((name) => <option key={name} value={name} />)}</datalist>
            <button className="os-btn" disabled={!newExercise.trim()} onClick={() => addExercise(newExercise)} type="button"><Plus aria-hidden size={14} /> 종목</button>
          </div>
          {groups.length > 0 ? (
            <button
              className="os-btn os-btn--ghost"
              onClick={() => onSaveTemplate({
                name: session.title?.trim() || `${WORKOUT_TYPE_LABELS[session.type]} 루틴`,
                workoutType: session.type,
                items: groups.map((group) => {
                  const working = group.sets.filter((set) => !set.isWarmup);
                  const last = working[working.length - 1] ?? group.sets[group.sets.length - 1];
                  return { exerciseName: group.name, sets: Math.max(working.length, 1), reps: last?.reps, weightKg: last?.weightKg };
                }),
              })}
              type="button"
            >
              이 구성을 루틴으로 저장
            </button>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}

function LastTimeHint({ isBodyweight, onProgress, previous, today }: { isBodyweight: boolean; onProgress: (field: "weightKg" | "reps") => void; previous?: ExercisePerformance; today: string }) {
  if (!previous) return <p className="workout-last workout-last--first">처음 하는 종목이에요</p>;
  const hasWeight = !isBodyweight && previous.sets.some((set) => set.weightKg);
  return (
    <div className="workout-last">
      <span><b>지난번 {formatShortDate(previous.date, today)}</b> {describePerformance(previous.sets, !isBodyweight)}</span>
      <span className="workout-last__actions">
        {hasWeight ? <button className="os-chip" onClick={() => onProgress("weightKg")} type="button">+2.5kg</button> : null}
        <button className="os-chip" onClick={() => onProgress("reps")} type="button">+1회</button>
      </span>
    </div>
  );
}

function bestLabel(sets: WorkoutSetRecord[]) {
  const best = Math.max(0, ...sets.filter((set) => !set.isWarmup).map((set) => estimateOneRepMax(set.weightKg, set.reps) ?? 0));
  return best ? `추정 1RM ${best}kg` : "";
}

let seq = 0;
export function tempId() {
  seq += 1;
  return `tmp-${Date.now()}-${seq}`;
}

export function newSet(sessionId: string, exerciseName: string): WorkoutSetRecord {
  return { id: tempId(), sessionId, exerciseName, setOrder: 1, isWarmup: false };
}
