"use client";

import { useEffect, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { MOOD_FACES, ScaleInput } from "@/components/ui/ScaleInput";
import { showErrorToast, showToast } from "@/components/ui/Toast";
import { formatDateKey } from "@/features/calendar/dateUtils";
import { useCheckins } from "@/features/checkin/useCheckins";
import type { DailyCheckinRecord } from "@/types/domain";

const FIELDS: Array<{ key: "energy" | "stress" | "focus" | "sleepQuality"; label: string; hint: string }> = [
  { key: "energy", label: "에너지", hint: "1 방전 · 5 넘침" },
  { key: "stress", label: "스트레스", hint: "1 평온 · 5 극심" },
  { key: "focus", label: "집중", hint: "1 산만 · 5 몰입" },
  { key: "sleepQuality", label: "수면 질", hint: "1 엉망 · 5 개운" },
];

/** 30초 하루 체크인. 기분 한 번 탭이면 저장되고, 펼치면 세부 지표를 남긴다. */
export function DailyCheckinCard({ date }: { date: string }) {
  const { checkins, save } = useCheckins();
  const existing = checkins.find((item) => item.date === date);
  const [draft, setDraft] = useState<DailyCheckinRecord>(() => existing ?? emptyCheckin(date));
  const [isOpen, setIsOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setDraft(existing ?? emptyCheckin(date));
  }, [date, existing]);

  const persist = async (next: DailyCheckinRecord, quiet = false) => {
    setDraft(next);
    setIsSaving(true);
    try {
      await save(next);
      if (!quiet) {
        showToast("체크인을 저장했어요.");
        setIsOpen(false);
      }
    } catch (error) {
      showErrorToast(error, "체크인을 저장하지 못했어요. DB 갱신(supabase/patch.sql)이 적용됐는지 확인해 주세요.");
    } finally {
      setIsSaving(false);
    }
  };


  const isCompact = Boolean(draft.mood) && !isOpen;
  const detailText = FIELDS.filter((field) => draft[field.key]).map((field) => `${field.label} ${draft[field.key]}`).join(" · ");

  return (
    <section className={isCompact ? "os-card checkin-card checkin-card--compact" : "os-card checkin-card"} aria-label="하루 체크인">
      {isCompact ? (
        <button className="checkin-card__summary" onClick={() => setIsOpen(true)} type="button">
          <span className="checkin-card__face" aria-hidden>{MOOD_FACES[(draft.mood ?? 3) - 1]}</span>
          <span className="checkin-card__summary-text">
            <strong>{date === formatDateKey(new Date()) ? "오늘" : "이날"} 기분 {MOOD_WORDS[(draft.mood ?? 3) - 1]}</strong>
            <small>{detailText || draft.highlight || "에너지·스트레스·하이라이트 더 남기기"}</small>
          </span>
          <ChevronDown aria-hidden className="checkin-card__summary-chevron" size={16} />
        </button>
      ) : isOpen ? (
        <>
          <div className="checkin-card__head">
            <strong>{date === formatDateKey(new Date()) ? "오늘 어땠나요?" : "이날은 어땠나요?"}</strong>
            <button aria-expanded aria-label="체크인 접기" className="os-icon-btn" onClick={() => setIsOpen(false)} type="button"><ChevronUp aria-hidden size={18} /></button>
          </div>
          <ScaleInput ariaLabel="기분" labels={MOOD_FACES} onChange={(mood) => void persist({ ...draft, mood }, true)} value={draft.mood} />
        </>
      ) : (
        // 아직 기분이 없을 때는 한 줄: 얼굴을 누르면 바로 저장된다.
        <div className="checkin-card__quick">
          <strong>{date === formatDateKey(new Date()) ? "오늘 기분" : "이날 기분"}</strong>
          <ScaleInput ariaLabel="기분" labels={MOOD_FACES} onChange={(mood) => void persist({ ...draft, mood }, true)} value={draft.mood} />
        </div>
      )}
      {isOpen ? (
        <div className="checkin-card__body">
          {FIELDS.map((field) => (
            <div className="checkin-card__row" key={field.key}>
              <span>{field.label}<small>{field.hint}</small></span>
              <ScaleInput ariaLabel={field.label} onChange={(value) => setDraft((current) => ({ ...current, [field.key]: value }))} value={draft[field.key]} />
            </div>
          ))}
          <label className="os-field">
            <span>오늘의 하이라이트</span>
            <input onChange={(event) => setDraft((current) => ({ ...current, highlight: event.target.value }))} placeholder="가장 기억에 남는 한 가지" value={draft.highlight ?? ""} />
          </label>
          <label className="os-field">
            <span>메모</span>
            <textarea onChange={(event) => setDraft((current) => ({ ...current, note: event.target.value }))} placeholder="감정, 배운 점, 아쉬운 점" rows={2} value={draft.note ?? ""} />
          </label>
          <label className="os-field">
            <span>태그</span>
            <input onChange={(event) => setDraft((current) => ({ ...current, tags: event.target.value.split(/[,\s]+/).map((tag) => tag.replace(/^#/, "")).filter(Boolean) }))} placeholder="#야근 #가족 (띄어쓰기로 구분)" value={draft.tags.map((tag) => `#${tag}`).join(" ")} />
          </label>
          <button className="os-btn os-btn--primary" disabled={isSaving} onClick={() => void persist(draft)} type="button">{isSaving ? "저장 중..." : "체크인 저장"}</button>
        </div>
      ) : null}
    </section>
  );
}

const MOOD_WORDS = ["힘듦", "별로", "보통", "좋음", "최고"];

function emptyCheckin(date: string): DailyCheckinRecord {
  return { id: `checkin-${date}`, date, tags: [] };
}
