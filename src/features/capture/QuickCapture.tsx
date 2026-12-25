"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CornerDownLeft, SlidersHorizontal, Sparkles } from "lucide-react";
import { showErrorToast, showToast } from "@/components/ui/Toast";
import { MOOD_FACES } from "@/components/ui/ScaleInput";
import { parseQuickCapture, type QuickCaptureDraft } from "@/features/capture/parseQuickCapture";
import { buildWorkoutFromDraft, routeCapture, routeDestinations, type CaptureRoute } from "@/features/links/recordLinks";
import { WORKOUT_TYPE_LABELS } from "@/features/workout/workoutLabels";
import { guessExpenseCategory } from "@/features/ledger/expenseCategory";
import { EXPENSE_CATEGORY_LABELS } from "@/features/records/format/recordFormatters";
import type { useRecordsDataState } from "@/features/records/state/useRecordsDataState";

type Mutations = ReturnType<typeof useRecordsDataState>["mutations"];

export const QUICK_DRAFT_KEY = "dailyos:quick-draft";

const KIND_LABELS: Record<CaptureRoute, string> = {
  activity: "활동",
  workout: "운동",
  income: "수입",
  log: "하루기록",
  task: "할 일",
  weight: "체중",
};

const EXAMPLES = ["점심 성수에서 민지랑 김치찌개 12000원", "내일 3시 치과 예약", "오후 6:30 러닝 40분 기분 좋음", "메모: 오늘은 집중이 잘 됐다", "몸무게 72.4"];

export function QuickCapture({ date, mutations }: { date: string; mutations: Mutations }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const draft = useMemo(() => (text.trim() ? parseQuickCapture(text, date) : null), [date, text]);
  const route = draft ? routeCapture(draft, text) : null;
  const placeholder = useMemo(() => EXAMPLES[new Date().getMinutes() % EXAMPLES.length], []);

  const save = async () => {
    if (!draft || isSaving) return;
    if (draft.kind === "weight" && !draft.weightKg) return;
    if ((draft.kind === "activity" || draft.kind === "task") && !draft.title) return;
    setIsSaving(true);
    try {
      await saveDraft(draft, text, mutations, (path) => router.push(path));
      setText("");
    } catch (error) {
      showErrorToast(error);
    } finally {
      setIsSaving(false);
    }
  };

  const openDetail = () => {
    if (!draft) return;
    try { sessionStorage.setItem(QUICK_DRAFT_KEY, JSON.stringify(draft)); } catch { /* 저장소가 막혀도 빈 폼으로 연다. */ }
    const type = route === "task" ? "task" : route === "log" ? "log" : route === "income" ? "income" : route === "weight" || route === "workout" ? "health" : "activity";
    router.push(`/m/record?create=${type}&date=${draft.date}&return=${encodeURIComponent(`/m/day?date=${date}`)}`);
  };

  return (
    <section className="quick-capture" aria-label="한 줄 기록">
      <div className="quick-capture__field">
        <Sparkles aria-hidden className="quick-capture__icon" size={16} />
        <input
          aria-label="한 줄로 기록하기"
          enterKeyHint="done"
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing) {
              event.preventDefault();
              void save();
            }
          }}
          placeholder={placeholder}
          value={text}
        />
        {draft ? (
          <>
            <button aria-label="자세히 입력" className="quick-capture__button quick-capture__button--ghost" onClick={openDetail} title="자세히 입력" type="button">
              <SlidersHorizontal aria-hidden size={16} />
            </button>
            <button aria-label="저장" className="quick-capture__button" disabled={isSaving} onClick={() => void save()} title="저장 (Enter)" type="button">
              <CornerDownLeft aria-hidden size={16} />
            </button>
          </>
        ) : null}
      </div>
      {draft ? (
        <div className="quick-capture__chips" aria-live="polite">
          <span className="os-chip os-chip--active">{route ? KIND_LABELS[route] : ""}</span>
          {draft.date !== date ? <span className="os-chip">{draft.date.slice(5).replace("-", "/")}</span> : null}
          {draft.startTime ? <span className="os-chip">{draft.startTime}{draft.endTime ? `–${draft.endTime}` : ""}</span> : null}
          {draft.category && route !== "workout" ? <span className="os-chip">#{draft.category}</span> : null}
          {draft.title && draft.kind !== "log" ? <span className="os-chip os-chip--strong">{draft.title}</span> : null}
          {draft.placeName ? <span className="os-chip">📍 {draft.placeName}</span> : null}
          {draft.companions.map((name) => <span className="os-chip" key={name}>👤 {name}</span>)}
          {draft.amount ? <span className="os-chip">₩{draft.amount.toLocaleString("ko-KR")}{route === "activity" || route === "task" ? ` · ${EXPENSE_CATEGORY_LABELS[guessExpenseCategory({ activityCategory: draft.category, placeName: draft.placeName, title: draft.title ?? "" })]}` : ""}</span> : null}
          {draft.weightKg ? <span className="os-chip">{draft.weightKg}kg</span> : null}
          {draft.distanceKm ? <span className="os-chip">{draft.distanceKm}km</span> : null}
          {draft.durationMinutes && route === "workout" ? <span className="os-chip">{draft.durationMinutes}분</span> : null}
          {draft.mood ? <span className="os-chip">{MOOD_FACES[draft.mood - 1]}</span> : null}
          {route ? <span className="quick-capture__dest">→ {routeDestinations(route, draft).join(" · ")}에 저장</span> : null}
        </div>
      ) : null}
    </section>
  );
}

async function saveDraft(draft: QuickCaptureDraft, rawText: string, mutations: Mutations, navigate: (path: string) => void) {
  const stamp = Date.now();
  const timed = Boolean(draft.startTime);
  const route = routeCapture(draft, rawText);

  if (route === "workout") {
    const session = buildWorkoutFromDraft(draft, rawText, `workout-${stamp}`);
    const saved = await mutations.createWorkout(session);
    const label = session.title || WORKOUT_TYPE_LABELS[session.type];
    showToast({
      message: `${label} ${session.durationMinutes}분${session.distanceKm ? ` · ${session.distanceKm}km` : ""} 기록을 운동과 타임라인에 남겼어요.`,
      actionLabel: "운동 보기",
      onAction: () => navigate("/m/other?view=workout"),
    });
    return saved;
  }

  if (draft.kind === "activity") {
    const saved = await mutations.saveActivity({
      id: `activity-${stamp}`,
      date: draft.date,
      title: draft.title,
      category: draft.category ?? "기타",
      isAllDay: !timed,
      startTime: draft.startTime,
      endTime: draft.endTime,
      companions: draft.companions.length ? draft.companions.join(", ") : undefined,
      expenseAmount: draft.amount,
      placeName: draft.placeName,
      food: draft.food,
      mood: draft.mood,
    });
    showToast({
      message: `"${draft.title}" → ${routeDestinations(route, draft).join(" · ")}에 기록했어요.`,
      actionLabel: saved ? "되돌리기" : undefined,
      onAction: saved ? () => mutations.deleteActivity(saved.id) : undefined,
    });
    return;
  }

  if (draft.kind === "task") {
    const saved = await mutations.createTask({
      id: `task-${stamp}`,
      title: draft.title,
      status: "todo",
      priority: "normal",
      scheduledDate: draft.date,
      isAllDay: !timed,
      startTime: draft.startTime,
      endTime: draft.endTime,
      deferredCount: 0,
      expenseAmount: draft.amount,
      companions: draft.companions.length ? draft.companions.join(", ") : undefined,
    });
    showToast({
      message: `할 일 "${draft.title}"을(를) ${draft.date.slice(5).replace("-", "/")} 계획에 추가했어요.`,
      actionLabel: saved ? "되돌리기" : undefined,
      onAction: saved ? () => mutations.deleteTask(saved.id) : undefined,
    });
    return;
  }

  if (draft.kind === "log") {
    await mutations.createDailyLog(draft.date, draft.memo || draft.title);
    showToast("하루기록을 남겼어요.");
    return;
  }

  if (draft.kind === "weight" && draft.weightKg) {
    await mutations.createWeight({ id: `weight-${stamp}`, date: draft.date, weightKg: draft.weightKg, measuredFasted: false });
    showToast(`체중 ${draft.weightKg}kg을 기록했어요.`);
    return;
  }

  if (draft.kind === "income" && draft.amount) {
    await mutations.createIncome({ id: `income-${stamp}`, date: draft.date, title: draft.title || "수입", amount: draft.amount, category: "etc" });
    showToast("수입을 기록했어요.");
    return;
  }

  throw new Error("금액이나 값을 함께 적어 주세요.");
}
