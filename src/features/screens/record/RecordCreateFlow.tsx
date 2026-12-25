"use client";

import { useEffect, useState } from "react";
import { Activity, Banknote, Bed, CalendarCheck2, CalendarDays, Camera, Dumbbell, HeartPulse, NotebookPen, Sunrise } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { showToast } from "@/components/ui/Toast";
import { QUICK_DRAFT_KEY, QuickCapture } from "@/features/capture/QuickCapture";
import type { QuickCaptureDraft } from "@/features/capture/parseQuickCapture";
import type { CalendarEvent } from "@/features/calendar/data";
import { formatDateKey } from "@/features/calendar/dateUtils";
import { useRecordsDataState } from "@/features/records/state/useRecordsDataState";
import { createPersonInDb, fetchPeopleFromDb } from "@/features/data/people/api";
import type { PersonRecord, TaskItem, LifeActivityRecord } from "@/types/domain";
import type { RecordLinkTargetOption } from "@/features/screens/record/components/RecordLinkTargetField";
import { PlanCreateForm } from "@/features/screens/record/forms/PlanCreateForm";
import { IncomeCreateForm } from "@/features/screens/record/forms/IncomeCreateForm";
import { SleepWakeCreateForm } from "@/features/screens/record/forms/SleepWakeCreateForm";
import { ActivityCreateForm } from "@/features/screens/record/forms/ActivityCreateForm";
import { HealthCreateForm } from "@/features/screens/record/forms/HealthCreateForm";
import { LogCreateForm } from "@/features/screens/record/forms/LogCreateForm";
import { PhotoCreateForm } from "@/features/screens/record/forms/PhotoCreateForm";

type CreateType = "activity" | "task" | "event" | "log" | "health" | "photo" | "income" | "bedtime" | "wake";

type CreateChoice = { icon: typeof Activity; key: CreateType | "workout"; label: string };

/** 직접 고를 때의 묶음. 이름은 사용자가 떠올리는 말로 짓고, 운동은 운동 탭의 세션 기록으로 보낸다. */
const CREATE_GROUPS: Array<{ label: string; choices: CreateChoice[] }> = [
  { label: "하루", choices: [
    { icon: Activity, key: "activity", label: "활동·지출" },
    { icon: NotebookPen, key: "log", label: "일기" },
    { icon: Camera, key: "photo", label: "사진" },
  ] },
  { label: "계획", choices: [
    { icon: CalendarCheck2, key: "task", label: "할 일" },
    { icon: CalendarDays, key: "event", label: "일정" },
  ] },
  { label: "몸", choices: [
    { icon: Dumbbell, key: "workout", label: "운동" },
    { icon: HeartPulse, key: "health", label: "체중" },
    { icon: Bed, key: "bedtime", label: "취침" },
    { icon: Sunrise, key: "wake", label: "기상" },
  ] },
  { label: "돈", choices: [
    { icon: Banknote, key: "income", label: "수입" },
  ] },
];

const CREATE_TYPES: CreateType[] = ["activity", "task", "event", "log", "health", "photo", "income", "bedtime", "wake"];

export function RecordCreateFlow() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data, isLoading, mutations } = useRecordsDataState();
  const createPerson = async (name: string) => createPersonInDb({ name });
  const editType = parseCreateType(searchParams.get("edit"));
  const createType = parseCreateType(searchParams.get("create"));
  const editId = searchParams.get("id");
  const defaultDate = searchParams.get("date") ?? formatDateKey(new Date());
  const [step, setStep] = useState<"choose" | CreateType>(() => editType ?? createType ?? "choose");
  const [people, setPeople] = useState<PersonRecord[]>([]);
  const [message, setMessage] = useState("");
  // 한 줄 입력의 "자세히"에서 넘어온 초안. 한 번 읽고 비운다.
  const [quickDraft, setQuickDraft] = useState<QuickCaptureDraft | null>(null);
  useEffect(() => {
    if (editType) return;
    try {
      const raw = sessionStorage.getItem(QUICK_DRAFT_KEY);
      sessionStorage.removeItem(QUICK_DRAFT_KEY);
      if (raw) setQuickDraft(JSON.parse(raw) as QuickCaptureDraft);
    } catch {
      // 초안이 없거나 저장소가 막히면 빈 폼을 쓴다.
    }
  }, [editType]);

  useEffect(() => {
    if (editType) return;
    if (createType) setStep(createType);
  }, [createType, editType]);

  useEffect(() => {
    let isMounted = true;
    fetchPeopleFromDb()
      .then((records) => {
        if (isMounted) setPeople(records ?? []);
      })
      .catch((error) => console.error("Failed to load people list", error));

    return () => {
      isMounted = false;
    };
  }, []);

  const returnTo = searchParams.get("return");
  const finish = () => {
    showToast(editType ? "수정했어요." : "저장했어요.");
    // 저장 후에는 들어온 화면(또는 그날의 하루 화면)으로 돌아가 흐름을 유지한다.
    router.push(returnTo && returnTo.startsWith("/m/") ? returnTo : `/m/day?date=${defaultDate}`);
  };

  const renderChoice = ({ key, icon: Icon, label }: CreateChoice) => (
    <button className="record-hub__choice" key={key} type="button" onClick={() => (key === "workout" ? router.push("/m/other?view=workout&start=1") : setStep(key))}>
      <Icon aria-hidden size={17} />
      <span>{label}</span>
    </button>
  );

  const linkTargets: RecordLinkTargetOption[] = [
    ...data.activities.map((item) => ({ date: item.date, id: item.id, title: item.title, type: "activity" as const })),
    ...data.tasks.map((item) => ({ date: item.scheduledDate, id: item.id, title: item.title, type: "todo" as const })),
    ...data.events.filter((item) => item.type === "event").map((item) => ({ date: item.date, id: item.id, title: item.title, type: "event" as const })),
  ];

  const editTargetExists = !editType || !editId || (
    editType === "activity" ? data.activities.some((item) => item.id === editId) :
    editType === "task" ? data.tasks.some((item) => item.id === editId) :
    editType === "event" ? data.events.some((item) => item.id === editId) :
    editType === "log" ? data.dailyLogs.some((item) => item.id === editId) :
    editType === "photo" ? data.lifePhotos.some((item) => item.id === editId) :
    editType === "income" ? data.incomes.some((item) => item.id === editId) :
    editType === "health" ? data.workouts.some((item) => item.id === editId) : true
  );

  if (editType && editId && !editTargetExists) {
    return <div className="life-page"><div className="life-calendar-db-empty">{isLoading ? "수정할 내용을 불러오는 중..." : "수정할 내용을 찾지 못했습니다."}</div></div>;
  }

  return (
    <div className="life-page">
      <div className="life-axis-view">
        {step === "choose" ? (
          <div className="os-page record-hub">
            <QuickCapture date={defaultDate} mutations={mutations} />
            <p className="record-hub__lead">한 줄로 적으면 알아서 나눠 담아요. 직접 고르려면 아래에서.</p>
            {CREATE_GROUPS.map(({ label, choices }) => (
              <section className="record-hub__group" key={label} aria-label={label}>
                <h2>{label}</h2>
                <div className="record-hub__choices">{choices.map(renderChoice)}</div>
              </section>
            ))}
          </div>
        ) : null}

        {step === "activity" ? (
          <ActivityCreateForm
            key={editType === "activity" ? data.activities.find((item) => item.id === editId)?.id ?? "activity-loading" : quickDraft ? "activity-quick" : "activity-create"}
            defaultDate={defaultDate}
            initialActivity={editType === "activity" ? data.activities.find((item) => item.id === editId) : undefined}
            message={message}
            onBack={() => setStep("choose")}
            onCreatePerson={createPerson}
            onDone={finish}
            onMessage={setMessage}
            onSave={async (payload) => {
              await mutations.saveActivity(payload);
              setMessage("활동을 추가했어요.");
            }}
            people={people}
            prefill={quickDraft?.kind === "activity" ? quickDraftToActivity(quickDraft) : undefined}
          />
        ) : null}

        {step === "log" ? (
          <LogCreateForm
            key={editType === "log" ? data.dailyLogs.find((item) => item.id === editId)?.id ?? "log-loading" : "log-create"}
            defaultDate={defaultDate}
            initialLog={editType === "log" ? data.dailyLogs.find((item) => item.id === editId) : undefined}
            message={message}
            onBack={() => setStep("choose")}
            onDone={finish}
            onMessage={setMessage}
            onSave={async (date, content, linkedTarget) => {
              const existing = editType === "log" ? data.dailyLogs.find((item) => item.id === editId) : undefined;
              if (existing) await mutations.updateDailyLog({ ...existing, content, date, linkedTargetId: linkedTarget?.id, linkedTargetTitle: linkedTarget?.title, linkedTargetType: linkedTarget?.type });
              else await mutations.createDailyLog(date, content, linkedTarget);
              setMessage("기록을 추가했어요.");
            }}
            linkTargets={linkTargets}
          />
        ) : null}

        {step === "health" ? (
          <HealthCreateForm
            key={editType === "health" ? data.workouts.find((item) => item.id === editId)?.id ?? "health-loading" : "health-create"}
            defaultDate={defaultDate}
            initialWorkout={editType === "health" ? data.workouts.find((item) => item.id === editId) : undefined}
            message={message}
            onBack={() => setStep("choose")}
            onDone={finish}
            onMessage={setMessage}
            onSaveWorkout={editType === "health" ? mutations.updateWorkout : mutations.createWorkout}
            onSaveWeight={mutations.createWeight}
          />
        ) : null}

        {step === "photo" ? (
          <PhotoCreateForm
            key={editType === "photo" ? data.lifePhotos.find((item) => item.id === editId)?.id ?? "photo-loading" : "photo-create"}
            defaultDate={defaultDate}
            initialPhoto={editType === "photo" ? data.lifePhotos.find((item) => item.id === editId) : undefined}
            message={message}
            onBack={() => setStep("choose")}
            onDone={finish}
            onMessage={setMessage}
            onSavePhotos={mutations.uploadLifePhotos}
            onUpdatePhoto={mutations.updateLifePhotoDetails}
            linkTargets={linkTargets}
          />
        ) : null}

        {step === "income" ? (
          <IncomeCreateForm
            key={editType === "income" ? data.incomes.find((item) => item.id === editId)?.id ?? "income-loading" : "income-create"}
            defaultDate={defaultDate}
            initialRecord={editType === "income" ? data.incomes.find((item) => item.id === editId) : undefined}
            onBack={() => setStep("choose")}
            onDone={finish}
            onSave={editType === "income" ? mutations.updateIncome : mutations.createIncome}
          />
        ) : null}

        {step === "bedtime" || step === "wake" ? (
          <SleepWakeCreateForm
            defaultDate={defaultDate}
            mode={step}
            onBack={() => setStep("choose")}
            onDone={finish}
            onSave={mutations.saveActivity}
          />
        ) : null}

        {step === "event" ? (
          <EventTaskCreateFlow
            key={editType === "event" ? data.events.find((item) => item.id === editId)?.id ?? "event-loading" : "event-create"}
            defaultDate={defaultDate}
            kind="event"
            initialEvent={editType === "event" ? data.events.find((item) => item.id === editId) : undefined}
            onBack={() => setStep("choose")}
            onDone={finish}
            onSaveEvent={editType === "event" ? mutations.updateEvent : mutations.createEvent}
            onSaveTask={mutations.createTask}
            onCreatePerson={createPerson}
            people={people}
          />
        ) : null}

        {step === "task" ? (
          <EventTaskCreateFlow
            key={editType === "task" ? data.tasks.find((item) => item.id === editId)?.id ?? "task-loading" : "task-create"}
            defaultDate={defaultDate}
            kind="task"
            initialTask={editType === "task" ? data.tasks.find((item) => item.id === editId) : undefined}
            onBack={() => setStep("choose")}
            onDone={finish}
            onSaveEvent={mutations.createEvent}
            onSaveTask={editType === "task" ? mutations.updateTask : mutations.createTask}
            onCreatePerson={createPerson}
            people={people}
          />
        ) : null}
      </div>
    </div>
  );
}

function EventTaskCreateFlow({
  defaultDate,
  initialEvent,
  initialTask,
  kind,
  onBack,
  onDone,
  onSaveEvent,
  onCreatePerson,
  onSaveTask,
  people,
}: {
  defaultDate: string;
  initialEvent?: CalendarEvent;
  initialTask?: TaskItem;
  kind: "event" | "task";
  onBack: () => void;
  onCreatePerson: (name: string) => Promise<PersonRecord | null>;
  onDone: () => void;
  onSaveEvent: (event: CalendarEvent) => Promise<void> | void;
  onSaveTask: (task: TaskItem) => Promise<unknown> | void;
  people: PersonRecord[];
}) {
  return <PlanCreateForm defaultDate={defaultDate} initialEvent={initialEvent} initialTask={initialTask} kind={kind} onClose={onBack} onCreatePerson={onCreatePerson} onDone={onDone} onSaveEvent={onSaveEvent} onSaveTask={onSaveTask} people={people} />;
}

function parseCreateType(value: string | null): CreateType | null {
  return CREATE_TYPES.includes(value as CreateType) ? value as CreateType : null;
}

function quickDraftToActivity(draft: QuickCaptureDraft): Partial<LifeActivityRecord> {
  return {
    date: draft.date,
    title: draft.title,
    category: draft.category,
    startTime: draft.startTime,
    endTime: draft.endTime,
    isAllDay: !draft.startTime,
    companions: draft.companions.join(", ") || undefined,
    expenseAmount: draft.amount,
    food: draft.food,
    mood: draft.mood,
    memo: draft.placeName ? `장소: ${draft.placeName}` : undefined,
  };
}
