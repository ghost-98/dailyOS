"use client";

import { useMemo, useState } from "react";
import { ArrowLeft, Copy, Plus, Save, Trash2 } from "lucide-react";
import { ScaleInput } from "@/components/ui/ScaleInput";
import { WORKOUT_TYPE_LABELS, WORKOUT_TYPES, isDistanceType, isStrengthType } from "@/features/workout/workoutLabels";
import { estimateOneRepMax, formatPace, sessionVolume } from "@/features/workout/workoutMetrics";
import type { WorkoutCondition, WorkoutSession, WorkoutSetRecord, WorkoutTemplateRecord } from "@/types/domain";

export type SessionDraft = { session: WorkoutSession; sets: WorkoutSetRecord[] };

type Props = {
  draft: SessionDraft;
  exerciseNames: string[];
  isSaving: boolean;
  lastSetsByExercise: Map<string, WorkoutSetRecord[]>;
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

export function WorkoutSessionEditor({ draft, exerciseNames, isSaving, lastSetsByExercise, onCancel, onDelete, onSave, onSaveTemplate }: Props) {
  const [session, setSession] = useState(draft.session);
  const [sets, setSets] = useState(draft.sets);
  const [newExercise, setNewExercise] = useState("");
  // 자주 안 쓰는 항목은 접어 둔다. 이미 값이 있으면 펼친 채로 시작한다.
  const [showMore, setShowMore] = useState(() => Boolean(draft.session.title || draft.session.avgHeartRate || draft.session.calories || draft.session.rpe || draft.session.memo || draft.session.condition !== "normal"));
  const isStrength = isStrengthType(session.type);
  const isDistance = isDistanceType(session.type);

  const groups = useMemo(() => {
    const order: string[] = [];
    for (const set of sets) if (!order.includes(set.exerciseName)) order.push(set.exerciseName);
    return order.map((name) => ({ name, sets: sets.filter((set) => set.exerciseName === name) }));
  }, [sets]);

  const patchSession = (patch: Partial<WorkoutSession>) => setSession((current) => ({ ...current, ...patch }));
  const durationMinutes = Math.round((session.durationSeconds ?? session.durationMinutes * 60) / 60);

  const addExercise = (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    // 지난번 같은 종목 기록이 있으면 그대로 불러와 "지난번보다 조금 더"를 쉽게 만든다.
    const previous = lastSetsByExercise.get(trimmed);
    const seed = previous?.length
      ? previous.map((set) => ({ ...set, id: tempId(), sessionId: session.id }))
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

  const patchSet = (id: string, patch: Partial<WorkoutSetRecord>) => setSets((current) => current.map((set) => (set.id === id ? { ...set, ...patch } : set)));
  const removeSet = (id: string) => setSets((current) => current.filter((set) => set.id !== id));

  const submit = () => {
    const cleanSets = sets.filter((set) => set.exerciseName.trim() && (set.reps || set.weightKg || set.durationSeconds || set.distanceKm));
    onSave({ session: { ...session, durationMinutes: Math.max(durationMinutes, 1) }, sets: cleanSets });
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
        <div className="os-chip-row" role="radiogroup" aria-label="운동 유형">
          {WORKOUT_TYPES.map((type) => (
            <button aria-checked={session.type === type} className={session.type === type ? "os-chip os-chip--active" : "os-chip"} key={type} onClick={() => patchSession({ type })} role="radio" type="button">{type === "etc" ? "기타" : WORKOUT_TYPE_LABELS[type]}</button>
          ))}
        </div>
        <div className="os-form-grid">
          <label className="os-field"><span>날짜</span><input onChange={(event) => patchSession({ date: event.target.value })} type="date" value={session.date} /></label>
          <label className="os-field"><span>시작</span><input onChange={(event) => patchSession({ startTime: event.target.value || undefined, isAllDay: !event.target.value })} type="time" value={session.startTime ?? ""} /></label>
          <label className="os-field"><span>시간(분)</span><input inputMode="numeric" min={1} onChange={(event) => { const minutes = Number(event.target.value) || 0; patchSession({ durationMinutes: minutes, durationSeconds: minutes * 60 }); }} type="number" value={durationMinutes || ""} /></label>
          {isDistance ? <label className="os-field"><span>거리(km)</span><input inputMode="decimal" onChange={(event) => patchSession({ distanceKm: event.target.value ? Number(event.target.value) : undefined })} step="0.01" type="number" value={session.distanceKm ?? ""} /></label> : null}
        </div>
        {isDistance && formatPace(session) ? <p className="os-muted">평균 페이스 {formatPace(session)}</p> : null}
        <button aria-expanded={showMore} className="os-more-btn os-more-btn--plain" onClick={() => setShowMore((value) => !value)} type="button">
          {showMore ? "간단히" : "이름·컨디션·강도·메모 더 남기기"}
        </button>
        {showMore ? <>
        <div className="os-form-grid">
          <label className="os-field"><span>이름</span><input onChange={(event) => patchSession({ title: event.target.value })} placeholder={`예: ${isStrength ? "하체 데이" : "한강 러닝"}`} value={session.title ?? ""} /></label>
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
            <span className="os-muted">볼륨 {sessionVolume(sets).toLocaleString("ko-KR")}kg</span>
          </div>
          {groups.map((group) => (
            <div className="workout-exercise" key={group.name}>
              <div className="workout-exercise__head">
                <strong>{group.name}</strong>
                <span className="os-muted">{bestLabel(group.sets)}</span>
              </div>
              <div className="workout-set-table" role="table" aria-label={`${group.name} 세트`}>
                <div className="workout-set-row workout-set-row--head" role="row"><span>세트</span><span>kg</span><span>회</span><span /></div>
                {group.sets.map((set, index) => (
                  <div className={set.isWarmup ? "workout-set-row workout-set-row--warmup" : "workout-set-row"} key={set.id} role="row">
                    <span>{index + 1}</span>
                    <input aria-label="무게" inputMode="decimal" onChange={(event) => patchSet(set.id, { weightKg: event.target.value ? Number(event.target.value) : undefined })} step="0.5" type="number" value={set.weightKg ?? ""} />
                    <input aria-label="횟수" inputMode="numeric" onChange={(event) => patchSet(set.id, { reps: event.target.value ? Number(event.target.value) : undefined })} type="number" value={set.reps ?? ""} />
                    <button aria-label="세트 삭제" className="os-icon-btn" onClick={() => removeSet(set.id)} type="button"><Trash2 aria-hidden size={14} /></button>
                  </div>
                ))}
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
              placeholder="종목 이름 (예: 스쿼트)"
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
