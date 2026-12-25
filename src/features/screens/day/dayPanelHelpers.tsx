"use client";

import { Moon, Pencil, Plus, Sunrise, Trash2 } from "lucide-react";
import type { DayActivityItem, DayCounterItem, DayFinanceTotals, DayItemActions, DayPhotoItem, DayRouteStop, DayStandalonePhotoGroup, DayWorkoutItem } from "@/features/screens/day/dayDetailTypes";
import { parseCompanions } from "@/features/records/people/recordPeople";
import { getTimelineTimeLabel } from "@/features/calendar/calendarViewHelpers";
import { categoryLabels } from "@/features/calendar/presentation";
import type { CalendarCategory, DayTimelineItem, ExternalCalendarItem } from "@/features/calendar/types";

export function getFinanceTotals(items: DayTimelineItem[]): DayFinanceTotals {
  return items.reduce(
    (totals, item) => {
      if (!("external" in item) || item.external.amount === undefined) return totals;
      if (item.external.type === "expense") totals.expense += item.external.amount;
      if (item.external.type === "income") totals.income += item.external.amount;
      totals.net = totals.income - totals.expense;
      return totals;
    },
    { expense: 0, income: 0, net: 0 },
  );
}

export function getTopValues(values: string[]): DayCounterItem[] {
  const counts = new Map<string, number>();
  values.filter(Boolean).forEach((value) => counts.set(value, (counts.get(value) ?? 0) + 1));
  return [...counts.entries()].map(([value, count]) => ({ count, value })).sort((left, right) => right.count - left.count || left.value.localeCompare(right.value));
}

export function getUniqueCompanionCount(items: DayActivityItem[]) {
  return new Set(items.flatMap((item) => parseCompanions(item.external.companions))).size;
}

export function getTimelineRowTitle(row: { group?: DayStandalonePhotoGroup; item?: DayActivityItem | DayWorkoutItem | Extract<DayTimelineItem, { task: unknown }> | null; mode?: "bedtime" | "wake" }) {
  if (row.mode) return row.mode === "wake" ? "기상" : "취침";
  if (row.group) return row.group.timeLabel;
  if (!row.item) return "";
  if ("task" in row.item) return row.item.task.title;
  return row.item.external.title;
}

export function buildDayRouteStops(items: DayTimelineItem[]): DayRouteStop[] {
  const stops: DayRouteStop[] = [];
  const targetPlaces = buildLinkedTargetPlaceMap(items);
  const photoItems = items.filter((item): item is DayPhotoItem => "external" in item && item.external.type === "photo");
  const linkedPhotosByActivityId = buildLinkedPhotoMap(photoItems);

  items.forEach((item) => {
    if ("event" in item && item.event.place) {
      const linkedPhotos = photoItems.filter((photo) => photo.external.linkedTargetId === item.event.id && photo.external.linkedTargetType === "event");
      stops.push({
        address: item.event.place.address,
        id: item.id,
        label: categoryLabels[item.event.type as CalendarCategory],
        latitude: item.event.place.latitude,
        longitude: item.event.place.longitude,
        name: item.event.place.name,
        providerName: item.event.place.providerName,
        providerPlaceId: item.event.place.providerPlaceId,
        photos: linkedPhotos,
        sortMinutes: item.sortMinutes,
        timeLabel: item.timeLabel,
      });
      return;
    }

    if ("task" in item && item.task.place) {
      const linkedPhotos = photoItems.filter((photo) => photo.external.linkedTargetId === item.task.id && photo.external.linkedTargetType === "todo");
      stops.push({
        address: item.task.place.address,
        id: item.id,
        label: "할 일",
        latitude: item.task.place.latitude,
        longitude: item.task.place.longitude,
        name: item.task.place.name,
        providerName: item.task.place.providerName,
        providerPlaceId: item.task.place.providerPlaceId,
        photos: linkedPhotos,
        sortMinutes: item.sortMinutes,
        timeLabel: item.timeLabel,
      });
      return;
    }

    if ("external" in item && item.external.type === "activity") {
      const linkedPhotos = linkedPhotosByActivityId.get(item.external.id) ?? [];
      const photoSource = linkedPhotos.find((photo) => typeof photo.external.placeLatitude === "number" && typeof photo.external.placeLongitude === "number");
      if (item.external.placeName) {
        stops.push({
          address: item.external.placeAddress,
          id: item.id,
          label: "활동",
          latitude: item.external.placeLatitude ?? photoSource?.external.placeLatitude,
          longitude: item.external.placeLongitude ?? photoSource?.external.placeLongitude,
          name: item.external.placeName,
          providerName: item.external.placeProviderName,
          providerPlaceId: item.external.placeProviderId,
          photos: linkedPhotos,
          sortMinutes: item.sortMinutes,
          timeLabel: item.timeLabel,
        });
        return;
      }

      if (photoSource) {
        stops.push({
          id: item.id,
          label: "활동",
          latitude: photoSource.external.placeLatitude,
          longitude: photoSource.external.placeLongitude,
          name: item.external.title,
          photos: linkedPhotos,
          sortMinutes: item.sortMinutes,
          timeLabel: item.timeLabel,
        });
        return;
      }
    }

    if ("external" in item && item.external.type === "photo") {
      const photoItem = item as DayPhotoItem;
      if (item.external.linkedTargetType === "activity" && item.external.linkedTargetId) return;

      if (!item.external.linkedTargetId) {
        if (typeof item.external.placeLatitude !== "number" || typeof item.external.placeLongitude !== "number") return;
        stops.push({
          address: item.external.placeAddress,
          id: item.id,
          label: "사진",
          latitude: item.external.placeLatitude,
          longitude: item.external.placeLongitude,
          name: getPhotoStopName(item.external),
          photos: [photoItem],
          sortMinutes: item.sortMinutes,
          timeLabel: formatPhotoTimeLabel(item.external),
        });
        return;
      }

      const linkedPlace =
        item.external.linkedTargetId && item.external.linkedTargetType ? targetPlaces.get(`${item.external.linkedTargetType}:${item.external.linkedTargetId}`) : undefined;
      if (!linkedPlace) return;
      stops.push({
        address: linkedPlace.address,
        id: item.id,
        label: "사진",
        latitude: linkedPlace.latitude,
        longitude: linkedPlace.longitude,
        name: `${formatPhotoTimeLabel(item.external)} 사진`,
        providerName: linkedPlace.providerName,
        providerPlaceId: linkedPlace.providerPlaceId,
        photos: [photoItem],
        sortMinutes: item.sortMinutes,
        timeLabel: formatPhotoTimeLabel(item.external),
      });
    }
  });

  return stops
    .sort((left, right) => (left.sortMinutes ?? 0) - (right.sortMinutes ?? 0))
    .filter((stop, index, array) => {
      const previous = array[index - 1];
      if (!previous) return true;
      return `${previous.name}|${previous.address ?? ""}` !== `${stop.name}|${stop.address ?? ""}`;
    });
}

function buildLinkedTargetPlaceMap(items: DayTimelineItem[]) {
  const placeMap = new Map<string, { address?: string; latitude?: number; longitude?: number; name: string; providerName?: string; providerPlaceId?: string }>();

  items.forEach((item) => {
    if ("event" in item && item.event.place) {
      placeMap.set(`${item.event.type}:${item.event.id}`, {
        address: item.event.place.address,
        latitude: item.event.place.latitude,
        longitude: item.event.place.longitude,
        name: item.event.place.name,
        providerName: item.event.place.providerName,
        providerPlaceId: item.event.place.providerPlaceId,
      });
      return;
    }

    if ("task" in item && item.task.place) {
      placeMap.set(`todo:${item.task.id}`, {
        address: item.task.place.address,
        latitude: item.task.place.latitude,
        longitude: item.task.place.longitude,
        name: item.task.place.name,
        providerName: item.task.place.providerName,
        providerPlaceId: item.task.place.providerPlaceId,
      });
      return;
    }

    if ("external" in item && item.external.type === "activity" && item.external.placeName) {
      placeMap.set(`activity:${item.external.id}`, {
        address: item.external.placeAddress,
        latitude: item.external.placeLatitude,
        longitude: item.external.placeLongitude,
        name: item.external.placeName,
        providerName: item.external.placeProviderName,
        providerPlaceId: item.external.placeProviderId,
      });
    }
  });

  return placeMap;
}

export function buildLinkedPhotoMap(photoItems: DayPhotoItem[]) {
  const map = new Map<string, DayPhotoItem[]>();

  photoItems.forEach((item) => {
    if (item.external.linkedTargetType !== "activity" || !item.external.linkedTargetId) return;
    const existing = map.get(item.external.linkedTargetId) ?? [];
    existing.push(item);
    map.set(item.external.linkedTargetId, existing);
  });

  return map;
}

export function buildStandalonePhotoGroups(photoItems: DayPhotoItem[]): DayStandalonePhotoGroup[] {
  const groups = new Map<string, DayStandalonePhotoGroup>();

  photoItems
    .filter((item) => !item.external.linkedTargetId)
    .forEach((item) => {
      const key = `${item.sortMinutes}-${formatPhotoTimeLabel(item.external)}`;
      const current = groups.get(key);
      if (current) {
        current.items.push(item);
        return;
      }
      groups.set(key, {
        id: `photo-group-${key}`,
        items: [item],
        sortMinutes: item.sortMinutes,
        timeLabel: formatPhotoTimeLabel(item.external),
      });
    });

  return [...groups.values()].sort((left, right) => left.sortMinutes - right.sortMinutes);
}

function formatPhotoTimeLabel(photo: ExternalCalendarItem) {
  if (photo.takenAt) {
    return new Intl.DateTimeFormat("ko-KR", { hour: "2-digit", minute: "2-digit" }).format(new Date(photo.takenAt));
  }
  return photo.startTime ? getTimelineTimeLabel(photo.startTime, photo.isAllDay) : "기록";
}

export function formatTimelineRange(startTime: string | undefined, endTime: string | undefined) {
  if (!startTime) return "시간 없음";
  return endTime ? `${startTime} ~ ${endTime}` : startTime;
}

function getPhotoStopName(photo: ExternalCalendarItem) {
  const timeLabel = formatPhotoTimeLabel(photo);
  const subject = photo.placeName || photo.caption || "사진";
  return `${timeLabel} ${subject}`;
}

export function getStandalonePhotoGroupSummary(group: DayStandalonePhotoGroup) {
  const firstPhoto = group.items[0];
  if (!firstPhoto) return "이 시간대에 남은 사진 기록";
  if (group.items.length === 1) return firstPhoto.external.caption || firstPhoto.external.meta || "이 시간대에 남은 사진 기록";
  return `${firstPhoto.external.caption || firstPhoto.external.meta || "사진 기록"} 외 ${group.items.length - 1}장`;
}

export function renderBoundaryRow({
  actions,
  boundaryEntries,
  isActivityEditMode,
  isLoading,
  mode,
  isPlaceExpanded,
  onAdd,
  onDelete,
  onEdit,
  onTogglePlace,
}: {
  actions?: DayItemActions;
  boundaryEntries: { bedtime: DayActivityItem | null; wake: DayActivityItem | null };
  isActivityEditMode: boolean;
  isLoading: boolean;
  mode: "bedtime" | "wake";
  isPlaceExpanded: boolean;
  onAdd: () => void;
  onDelete: () => void;
  onEdit: () => void;
  onTogglePlace: () => void;
}) {
  const item = mode === "wake" ? boundaryEntries.wake : boundaryEntries.bedtime;
  const hasItem = Boolean(item);
  const BoundaryIcon = mode === "wake" ? Sunrise : Moon;
  const timeLabel = item ? formatBoundaryTime(item) : "--:--";
  const placeLabel = item?.external.placeName ?? item?.external.memo ?? "";
  const canTogglePlace = hasItem && Boolean(placeLabel);

  return (
    <article className={`life-calendar-day-boundary-row life-calendar-day-boundary-row--${mode}`}
      data-empty={!hasItem && !isActivityEditMode} key={mode}>
      <span className="life-calendar-day-boundary-row__time">{timeLabel}</span>
      <span className="life-calendar-day-boundary-row__icon">
        <BoundaryIcon aria-hidden size={15} />
      </span>
      {canTogglePlace ? (
        <button
          aria-expanded={isPlaceExpanded}
          aria-label={isPlaceExpanded ? "장소 접기" : "장소 펼치기"}
          className={`life-calendar-day-boundary-row__place-button ${isPlaceExpanded ? "life-calendar-day-boundary-row__place-button--open" : ""}`}
          onClick={onTogglePlace}
          type="button"
        >
          <span className="life-calendar-day-boundary-row__place">{placeLabel}</span>
          <span className="life-calendar-day-boundary-row__place-toggle" aria-hidden>▾</span>
        </button>
      ) : !hasItem && !isLoading && actions && !isActivityEditMode ? (
        <button className="life-calendar-day-boundary-row__quick-add" onClick={onAdd} type="button">
          <Plus aria-hidden size={13} /> {mode === "wake" ? "기상 시간 남기기" : "취침 시간 남기기"}
        </button>
      ) : (
        <span className="life-calendar-day-boundary-row__place life-calendar-day-boundary-row__place--empty">{hasItem ? "" : mode === "wake" ? "기상" : "취침"}</span>
      )}
      <div className="life-calendar-day-boundary-row__actions">
        {actions && isActivityEditMode && !hasItem ? (
          <button aria-label={`${mode === "wake" ? "기상" : "취침"} 추가`} className="life-calendar-day-boundary-row__add" onClick={onAdd} type="button">
            <Plus aria-hidden size={14} />
            <span>추가</span>
          </button>
        ) : null}
        {actions && isActivityEditMode && hasItem ? (
          <>
            <button aria-label={`${mode === "wake" ? "기상" : "취침"} 수정`} onClick={onEdit} type="button">
              <Pencil aria-hidden size={14} />
            </button>
            <button aria-label={`${mode === "wake" ? "기상" : "취침"} 삭제`} onClick={onDelete} type="button">
              <Trash2 aria-hidden size={14} />
            </button>
          </>
        ) : null}
      </div>
    </article>
  );
}

function formatBoundaryTime(item: DayActivityItem) {
  return item.external.startTime ? `${item.external.startTime}${item.external.endTime ? ` ~ ${item.external.endTime}` : ""}` : item.timeLabel;
}

export function getDayWeightLabel(items: DayTimelineItem[]) {
  const weightItems = items
    .filter((item): item is Extract<DayTimelineItem, { external: ExternalCalendarItem }> => "external" in item && item.external.type === "weight")
    .slice()
    .sort((left, right) => left.sortMinutes - right.sortMinutes || left.id.localeCompare(right.id));
  const latestWeightItem = weightItems[weightItems.length - 1];
  if (!latestWeightItem) return "- kg";

  const weightValue = extractWeightValue(latestWeightItem.external.meta ?? latestWeightItem.external.title);
  return weightValue ? `${weightValue} kg` : "- kg";
}

function extractWeightValue(value: string) {
  const match = value.match(/(\d+(?:\.\d+)?)\s*kg/i);
  return match?.[1] ?? null;
}

export function buildBoundaryTimelineRows(boundaryEntries: { bedtime: DayActivityItem | null; wake: DayActivityItem | null }) {
  return [
    {
      id: "boundary-wake",
      item: boundaryEntries.wake,
      kind: "boundary" as const,
      mode: "wake" as const,
      sortMinutes: getBoundarySortMinutes(boundaryEntries.wake, "wake"),
      sortOrder: 0,
    },
    {
      id: "boundary-bedtime",
      item: boundaryEntries.bedtime,
      kind: "boundary" as const,
      mode: "bedtime" as const,
      sortMinutes: getBoundarySortMinutes(boundaryEntries.bedtime, "bedtime"),
      sortOrder: 3,
    },
  ];
}

function getBoundarySortMinutes(item: DayActivityItem | null, mode: "bedtime" | "wake") {
  if (item?.external.startTime) return item.sortMinutes;
  return mode === "wake" ? -1 : 24 * 60 + 1;
}
