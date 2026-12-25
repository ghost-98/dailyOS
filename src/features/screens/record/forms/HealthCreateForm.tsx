"use client";

import { useState } from "react";
import { FormField } from "@/components/ui/FormField";
import { showErrorToast } from "@/components/ui/Toast";
import { MobileSheetSubmitButton } from "@/components/ui/MobileSheetSubmitButton";
import { formatFullDate, getRoundedCurrentTime } from "@/features/calendar/dateUtils";
import type { WeightRecord, WorkoutSession } from "@/types/domain";
import { RecordCreateSheet } from "@/features/screens/record/components/RecordCreateSheet";

type HealthMode = "weight" | "running";

export function HealthCreateForm({
  defaultDate,
  initialWorkout,
  message,
  onBack,
  onDone,
  onMessage,
  onSaveWeight,
  onSaveWorkout,
}: {
  defaultDate: string;
  initialWorkout?: WorkoutSession;
  message: string;
  onBack: () => void;
  onDone: () => void;
  onMessage: (value: string) => void;
  onSaveWeight: (record: WeightRecord) => Promise<void> | void;
  onSaveWorkout: (session: WorkoutSession) => Promise<unknown> | void;
}) {
  const [mode, setMode] = useState<HealthMode>(initialWorkout ? "running" : "weight");
  const [date, setDate] = useState(initialWorkout?.date ?? defaultDate);
  const [weightKg, setWeightKg] = useState("");
  const [measuredAtTime, setMeasuredAtTime] = useState("");
  const [measuredFasted, setMeasuredFasted] = useState(true);
  const [distanceKm, setDistanceKm] = useState(initialWorkout?.distanceKm ? String(initialWorkout.distanceKm) : "");
  const [startTime, setStartTime] = useState(initialWorkout?.startTime ?? getRoundedCurrentTime());
  const [hasTime, setHasTime] = useState(initialWorkout ? !(initialWorkout.isAllDay ?? true) : true);
  const [durationMinutes, setDurationMinutes] = useState(initialWorkout ? String(Math.floor((initialWorkout.durationSeconds ?? initialWorkout.durationMinutes * 60) / 60)) : "");
  const [durationSeconds, setDurationSeconds] = useState(initialWorkout ? String((initialWorkout.durationSeconds ?? initialWorkout.durationMinutes * 60) % 60) : "");
  const [isSaving, setIsSaving] = useState(false);

  const save = async () => {
    setIsSaving(true);
    try {
      if (mode === "weight") {
        if (!weightKg || !measuredAtTime) return;
        await onSaveWeight({
          id: `weight-${Date.now()}`,
          date,
          weightKg: Number(weightKg),
          measuredAtTime,
          measuredFasted,
        });
      } else {
        const total = Number(durationMinutes || 0) * 60 + Number(durationSeconds || 0);
        if (!distanceKm || total <= 0) return;
        await onSaveWorkout({
          ...initialWorkout,
          id: initialWorkout?.id ?? `run-${Date.now()}`,
          condition: initialWorkout?.condition ?? "normal",
          date,
          distanceKm: Number(distanceKm),
          durationMinutes: Math.max(1, Math.ceil(total / 60)),
          durationSeconds: total,
          isAllDay: !hasTime,
          startTime: hasTime ? startTime || undefined : undefined,
          type: initialWorkout?.type ?? "running",
        });
      }
      onMessage(initialWorkout ? "운동을 수정했어요." : mode === "weight" ? "체중을 추가했어요." : "러닝을 추가했어요.");
      onDone();
    } catch (error) {
      showErrorToast(error);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <RecordCreateSheet
      dateLabel={formatFullDate(date)}
      onClose={onBack}
      submit={<MobileSheetSubmitButton disabled={isSaving} onClick={save}>{isSaving ? "저장 중..." : initialWorkout ? "수정 저장" : mode === "weight" ? "몸무게 추가" : "러닝 추가"}</MobileSheetSubmitButton>}
      title={initialWorkout ? "운동 수정" : "건강 추가"}
    >
      <div className="record-create-flow__form">
        {!initialWorkout ? <div className="os-seg os-seg--wide" role="radiogroup" aria-label="기록 종류">
          {([["weight", "몸무게"], ["running", "러닝"]] as const).map(([key, text]) => (
            <button aria-checked={mode === key} className={mode === key ? "os-seg__item os-seg__item--active" : "os-seg__item"} key={key} onClick={() => setMode(key)} role="radio" type="button">{text}</button>
          ))}
        </div> : null}
        <FormField label="날짜">
          <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
        </FormField>
        {mode === "weight" ? (
          <>
            <FormField label="몸무게">
              <input inputMode="decimal" placeholder="kg" type="number" value={weightKg} onChange={(event) => setWeightKg(event.target.value)} />
            </FormField>
            <FormField label="측정 시간">
              <input type="time" value={measuredAtTime} onChange={(event) => setMeasuredAtTime(event.target.value)} />
            </FormField>
            <FormField label="공복 여부">
              <label className="planner-option-toggle">
                <input checked={measuredFasted} type="checkbox" onChange={(event) => setMeasuredFasted(event.target.checked)} />
                <span>6시간 이상 공복</span>
              </label>
            </FormField>
          </>
        ) : (
          <>
            <FormField label="운동 시각">
              <div className="record-create-flow__time-toggle-row" role="group" aria-label="운동 시간 설정">
                <button
                  aria-pressed={hasTime}
                  className={hasTime ? "planner-option-toggle planner-option-toggle--active" : "planner-option-toggle"}
                  onClick={() => setHasTime((current) => !current)}
                  type="button"
                >
                  <span>시간 사용</span>
                </button>
              </div>
              {hasTime ? (
                <div className="record-create-flow__time-grid">
                  <label className="record-create-flow__time-field">
                    <span>시작 시간</span>
                    <input type="time" value={startTime} onChange={(event) => setStartTime(event.target.value)} />
                  </label>
                </div>
              ) : null}
            </FormField>
            <FormField label="거리">
              <input inputMode="decimal" placeholder="km" type="number" value={distanceKm} onChange={(event) => setDistanceKm(event.target.value)} />
            </FormField>
            <FormField label="시간">
              <input inputMode="numeric" placeholder="분" type="number" value={durationMinutes} onChange={(event) => setDurationMinutes(event.target.value)} />
            </FormField>
            <FormField label="초">
              <input inputMode="numeric" max="59" placeholder="초" type="number" value={durationSeconds} onChange={(event) => setDurationSeconds(event.target.value)} />
            </FormField>
          </>
        )}
        {message ? <p className="life-health-message">{message}</p> : null}
      </div>
    </RecordCreateSheet>
  );
}
