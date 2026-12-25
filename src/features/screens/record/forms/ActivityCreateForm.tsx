"use client";

import { useEffect, useState } from "react";
import { Plus, X } from "lucide-react";
import { FormField } from "@/components/ui/FormField";
import { showErrorToast } from "@/components/ui/Toast";
import { MOOD_FACES, ScaleInput } from "@/components/ui/ScaleInput";
import { MobileSheetSubmitButton } from "@/components/ui/MobileSheetSubmitButton";
import { formatFullDate, getRoundedCurrentTime } from "@/features/calendar/dateUtils";
import { PeoplePickerField } from "@/components/shared/people/PeoplePickerField";
import { PlaceSearchField } from "@/components/shared/places/PlaceSearchField";
import type { PlanPlace, PersonRecord, LifeActivityRecord } from "@/types/domain";
import { FormSection, MoneyInput, RecordCreateSheet, TimeModeSeg } from "@/features/screens/record/components/RecordCreateSheet";
import { createActivityCategoryInDb, deleteActivityCategoryFromDb, fetchActivityCategoriesFromDb } from "@/features/data/records/activityCategories";

const BASE_ACTIVITY_CATEGORIES = ["생활", "이동", "업무", "공부", "만남", "운동", "식사", "소비", "수면", "독서", "영화", "기타"];

export function ActivityCreateForm({
  defaultDate,
  initialActivity,
  message,
  onBack,
  onCreatePerson,
  onDone,
  onMessage,
  onSave,
  people,
  prefill,
}: {
  defaultDate: string;
  initialActivity?: LifeActivityRecord;
  prefill?: Partial<LifeActivityRecord>;
  message: string;
  onBack: () => void;
  onCreatePerson: (name: string) => Promise<PersonRecord | null>;
  onDone: () => void;
  onMessage: (value: string) => void;
  onSave: (activity: LifeActivityRecord) => Promise<void> | void;
  people: PersonRecord[];
}) {
  const seed: Partial<LifeActivityRecord> | undefined = initialActivity ?? prefill;
  const [date, setDate] = useState(seed?.date ?? defaultDate);
  const [mood, setMood] = useState<number | undefined>(seed?.mood);
  const [title, setTitle] = useState(seed?.title ?? "");
  const [category, setCategory] = useState(seed?.category ?? "기타");
  const [customCategories, setCustomCategories] = useState<string[]>([]);
  const [customCategory, setCustomCategory] = useState("");
  const [isCategoryEditorOpen, setIsCategoryEditorOpen] = useState(false);
  const [startTime, setStartTime] = useState(seed?.startTime ?? getRoundedCurrentTime());
  const [endTime, setEndTime] = useState(seed?.endTime ?? "");
  const [hasTime, setHasTime] = useState(!(seed?.isAllDay ?? false));
  const [hasEndTime, setHasEndTime] = useState(Boolean(seed?.endTime));
  const [place, setPlace] = useState<PlanPlace | undefined>(() => toActivityPlace(initialActivity, "place"));
  const [startPlace, setStartPlace] = useState<PlanPlace | undefined>(() => toActivityPlace(initialActivity, "startPlace"));
  const [endPlace, setEndPlace] = useState<PlanPlace | undefined>(() => toActivityPlace(initialActivity, "endPlace"));
  const [transportMode, setTransportMode] = useState(seed?.transportMode ?? "");
  const [companions, setCompanions] = useState<string[]>(() => seed?.companions?.split(",").map((item) => item.trim()).filter(Boolean) ?? []);
  const [food, setFood] = useState(seed?.food ?? "");
  const [expenseAmount, setExpenseAmount] = useState(seed?.expenseAmount ? String(seed.expenseAmount) : "");
  const [memo, setMemo] = useState(seed?.memo ?? "");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    let isMounted = true;
    const loadCategories = async () => {
      try {
        const categories = await fetchActivityCategoriesFromDb();
        if (isMounted) setCustomCategories(categories ?? []);
      } catch (error) {
        console.error("Failed to load activity categories", error);
      }
    };
    void loadCategories();
    return () => { isMounted = false; };
  }, []);

  const categories = [...BASE_ACTIVITY_CATEGORIES, ...customCategories];

  const addCustomCategory = async () => {
    const nextCategory = customCategory.trim();
    if (!nextCategory || categories.includes(nextCategory)) return;
    const savedCategory = await createActivityCategoryInDb(nextCategory);
    if (!savedCategory) return;
    setCustomCategories((current) => [...current.filter((item) => item !== savedCategory), savedCategory].sort());
    setCategory(savedCategory);
    setCustomCategory("");
    setIsCategoryEditorOpen(false);
  };

  const removeCustomCategory = async (target: string) => {
    const deleted = await deleteActivityCategoryFromDb(target);
    if (!deleted) return;
    setCustomCategories((current) => current.filter((item) => item !== target));
    if (category === target) setCategory("기타");
  };

  const save = async () => {
    if (!title.trim()) return;
    setIsSaving(true);
    try {
      await onSave({
        ...initialActivity,
        id: initialActivity?.id ?? `activity-${Date.now()}`,
        date,
        title: title.trim(),
        category,
        isAllDay: !hasTime,
        startTime: hasTime ? startTime || undefined : undefined,
        endTime: hasTime && hasEndTime ? endTime || undefined : undefined,
        companions: companions.length > 0 ? companions.join(", ") : undefined,
        expenseAmount: expenseAmount ? Number(expenseAmount) : undefined,
        memo: memo.trim() || undefined,
        placeName: category === "이동" ? endPlace?.name : place?.name,
        placeAddress: category === "이동" ? endPlace?.address : place?.address,
        placeLatitude: category === "이동" ? endPlace?.latitude : place?.latitude,
        placeLongitude: category === "이동" ? endPlace?.longitude : place?.longitude,
        placeProviderName: category === "이동" ? endPlace?.providerName : place?.providerName,
        placeProviderId: category === "이동" ? endPlace?.providerPlaceId : place?.providerPlaceId,
        startPlaceName: category === "이동" ? startPlace?.name : undefined,
        startPlaceAddress: category === "이동" ? startPlace?.address : undefined,
        startPlaceLatitude: category === "이동" ? startPlace?.latitude : undefined,
        startPlaceLongitude: category === "이동" ? startPlace?.longitude : undefined,
        startPlaceProviderName: category === "이동" ? startPlace?.providerName : undefined,
        startPlaceProviderId: category === "이동" ? startPlace?.providerPlaceId : undefined,
        endPlaceName: category === "이동" ? endPlace?.name : undefined,
        endPlaceAddress: category === "이동" ? endPlace?.address : undefined,
        endPlaceLatitude: category === "이동" ? endPlace?.latitude : undefined,
        endPlaceLongitude: category === "이동" ? endPlace?.longitude : undefined,
        endPlaceProviderName: category === "이동" ? endPlace?.providerName : undefined,
        endPlaceProviderId: category === "이동" ? endPlace?.providerPlaceId : undefined,
        transportMode: category === "이동" ? transportMode.trim() || undefined : undefined,
        food: category === "식사" ? food.trim() || undefined : undefined,
        mood,
      });
      onMessage(initialActivity ? "활동을 수정했어요." : "활동을 추가했어요.");
      onDone();
    } catch (error) {
      showErrorToast(error);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <RecordCreateSheet dateLabel={formatFullDate(date)} onClose={onBack} submit={<MobileSheetSubmitButton disabled={!title.trim() || isSaving} onClick={save}>{isSaving ? "저장 중..." : initialActivity ? "수정 저장" : "활동 추가"}</MobileSheetSubmitButton>} title={initialActivity ? "활동 수정" : "활동 추가"} sectioned>
      <FormSection title="무엇을">
        <FormField label="제목">
          <input autoFocus placeholder="무엇을 했나요?" value={title} onChange={(event) => setTitle(event.target.value)} />
        </FormField>
        <FormField label="유형">
          <div className="record-create-flow__category-grid" role="list" aria-label="활동 유형">
            {categories.map((item) => {
              const isCustom = customCategories.includes(item);
              return (
                <span className={category === item ? "record-create-flow__category-item record-create-flow__category-item--active" : "record-create-flow__category-item"} key={item}>
                  <button aria-pressed={category === item} onClick={() => setCategory(item)} type="button">{item}</button>
                  {isCustom ? <button aria-label={`${item} 유형 삭제`} className="record-create-flow__category-remove" onClick={() => void removeCustomCategory(item)} type="button"><X aria-hidden size={11} /></button> : null}
                </span>
              );
            })}
            <button className="record-create-flow__category-add" onClick={() => setIsCategoryEditorOpen((current) => !current)} type="button">
              <Plus aria-hidden size={13} /> 유형 추가
            </button>
          </div>
          {isCategoryEditorOpen ? (
            <div className="record-create-flow__category-editor">
              <input
                aria-label="새 활동 유형"
                placeholder="새 유형"
                value={customCategory}
                onChange={(event) => setCustomCategory(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    void addCustomCategory();
                  }
                }}
              />
              <button disabled={!customCategory.trim()} onClick={() => void addCustomCategory()} type="button">추가</button>
            </div>
          ) : null}
        </FormField>
      </FormSection>
      <FormSection title="언제">
        <FormField label="날짜">
          <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
        </FormField>
        <FormField label="시간">
          <TimeModeSeg hasEndTime={hasEndTime} hasTime={hasTime} onChange={(next) => { setHasTime(next.hasTime); setHasEndTime(next.hasEndTime); }} />
          {hasTime ? (
            <div className="record-create-flow__time-grid">
              <label className="record-create-flow__time-field">
                <span>시작 시간</span>
                <input type="time" value={startTime} onChange={(event) => setStartTime(event.target.value)} />
              </label>
              {hasEndTime ? (
                <label className="record-create-flow__time-field">
                  <span>종료 시간</span>
                  <input type="time" value={endTime} onChange={(event) => setEndTime(event.target.value)} />
                </label>
              ) : null}
            </div>
          ) : null}
        </FormField>
      </FormSection>
      <FormSection title={category === "이동" ? "어디서 어디로 · 누구와" : "어디서 · 누구와"}>
        {category === "이동" ? (
          <div className="record-create-flow__conditional-section">
            <FormField label="출발지">
              <PlaceSearchField selectedPlace={startPlace} onSelect={setStartPlace} />
            </FormField>
            <FormField label="도착지">
              <PlaceSearchField selectedPlace={endPlace} onSelect={setEndPlace} />
            </FormField>
            <FormField label="이동 수단">
              <input placeholder="예: 도보, 지하철, 버스, 택시, 자차" value={transportMode} onChange={(event) => setTransportMode(event.target.value)} />
            </FormField>
          </div>
        ) : (
          <FormField label="장소">
            <PlaceSearchField selectedPlace={place} onSelect={setPlace} />
          </FormField>
        )}
        {category === "식사" ? (
          <div className="record-create-flow__conditional-section">
            <FormField label="식사 메뉴">
              <input placeholder="예: 샐러드, 라떼, 파스타" value={food} onChange={(event) => setFood(event.target.value)} />
            </FormField>
          </div>
        ) : null}
        <FormField label="함께한 사람">
          <PeoplePickerField onChange={setCompanions} onCreatePerson={onCreatePerson} people={people} selectedNames={companions} />
        </FormField>
      </FormSection>
      <FormSection title="더 남기기">
        <FormField label="지출">
          <MoneyInput onChange={setExpenseAmount} value={expenseAmount} />
        </FormField>
        <FormField label="기분">
          <ScaleInput ariaLabel="활동 기분" labels={MOOD_FACES} onChange={setMood} value={mood} />
        </FormField>
        <FormField label="메모">
          <textarea placeholder="간단한 메모" value={memo} onChange={(event) => setMemo(event.target.value)} />
        </FormField>
        {message ? <p className="life-health-message">{message}</p> : null}
      </FormSection>
    </RecordCreateSheet>
  );
}

function toActivityPlace(activity: LifeActivityRecord | undefined, prefix: "place" | "startPlace" | "endPlace"): PlanPlace | undefined {
  const name = activity?.[`${prefix}Name`];
  if (!name) return undefined;
  return {
    address: activity?.[`${prefix}Address`] ?? "",
    latitude: activity?.[`${prefix}Latitude`] ?? 0,
    longitude: activity?.[`${prefix}Longitude`] ?? 0,
    name,
    providerName: activity?.[`${prefix}ProviderName`],
    providerPlaceId: activity?.[`${prefix}ProviderId`],
  };
}
