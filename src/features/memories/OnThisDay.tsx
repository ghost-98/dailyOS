"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo } from "react";
import { ChevronRight, History } from "lucide-react";
import { formatShortDate } from "@/features/calendar/dateUtils";
import { findOnThisDay } from "@/features/memories/memoryLogic";
import { useRecordsDataState } from "@/features/records/state/useRecordsDataState";

/**
 * "n년 전 오늘" — 같은 날짜의 지난 기록을 하루 화면 아래에 조용히 보여 준다.
 * 기록이 없으면 아무것도 그리지 않는다.
 */
export function OnThisDay({ date }: { date: string }) {
  const { data } = useRecordsDataState();
  const memory = useMemo(() => findOnThisDay(date, data), [data, date]);
  if (!memory) return null;

  const { photos, items, yearsAgo, date: pastDate } = memory;
  return (
    <section className="os-card on-this-day" aria-label={`${yearsAgo}년 전 오늘`}>
      <div className="os-card__head">
        <strong><History aria-hidden size={15} /> {yearsAgo}년 전 오늘</strong>
        <Link className="os-text-btn on-this-day__more" href={`/m/day?date=${pastDate}`}>{formatShortDate(pastDate)} <ChevronRight aria-hidden size={14} /></Link>
      </div>
      {photos.length ? (
        <div className="on-this-day__photos">
          {photos.map((photo) => (
            <Link aria-label={`${formatShortDate(pastDate)} 사진`} href={`/m/day?date=${pastDate}`} key={photo.id}>
              {photo.fileUrl && !photo.mimeType?.startsWith("video/") ? <Image alt={photo.caption || ""} fill sizes="90px" src={photo.fileUrl} unoptimized /> : null}
            </Link>
          ))}
        </div>
      ) : null}
      {items.length ? (
        <ul className="on-this-day__items">
          {items.map((item) => <li key={item.key}><span className="os-muted">{item.label}</span> {item.text}</li>)}
        </ul>
      ) : null}
    </section>
  );
}
