"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CircleAlert, MapPin, MapPinOff, Plus, RotateCcw, Search, X } from "lucide-react";
import { PeriodFilterSheet } from "@/components/shared/date/PeriodFilterSheet";
import { PeriodSummaryBar } from "@/components/shared/date/PeriodSummaryBar";
import { PlaceSearchField } from "@/components/shared/places/PlaceSearchField";
import { SlideUpSheet } from "@/components/shared/sheets/SlideUpSheet";
import { IconButton } from "@/components/ui/IconButton";
import { MapPlaceCard } from "@/components/shared/maps/MapPlaceCard";
import { OtherMapCanvas } from "@/features/screens/other/components/OtherMapCanvas";
import type { OtherMapPlace } from "@/features/screens/other/components/OtherMapCanvas";
import type { MapPlaceResolutionStatus, OtherMapCanvasHandle } from "@/features/screens/other/components/OtherMapCanvas";
import { OtherTabShell } from "@/features/screens/other/components/OtherTabShell";
import { useRecordsDataState } from "@/features/records/state/useRecordsDataState";
import { DayPhotoDetail } from "@/features/screens/day/details/photos/DayPhotoDetail";
import { toDayPhotoItem } from "@/features/screens/other/utils/photoViewItems";
import type { LifePhotoRecord, PlanPlace } from "@/types/domain";
import { createDayRecordHref, createRecordFocusId } from "@/features/records/navigation/recordDeepLink";
import { createPlaceVerificationTarget, getPlaceVerificationKey, getPlaceVerificationNotice, usePlaceVerificationStatuses } from "@/components/shared/places/usePlaceVerificationStatuses";
import { formatShortDate } from "@/features/calendar/dateUtils";

export function OtherMapView() {
  const router = useRouter();
  const [isPlaceFormOpen, setIsPlaceFormOpen] = useState(false);
  const [isPeriodOpen, setIsPeriodOpen] = useState(false);
  const [selectedPlace, setSelectedPlace] = useState<PlanPlace>();
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [query, setQuery] = useState("");
  const [activePlaceId, setActivePlaceId] = useState<string | null>(null);
  const [expandedPlaceIds, setExpandedPlaceIds] = useState<Set<string>>(() => new Set());
  const [photoViewerItems, setPhotoViewerItems] = useState<LifePhotoRecord[]>([]);
  const [resolutionStatuses, setResolutionStatuses] = useState<Record<string, MapPlaceResolutionStatus>>({});
  const mapRef = useRef<OtherMapCanvasHandle | null>(null);
  const placeCardRefs = useRef(new Map<string, HTMLElement>());
  const { data } = useRecordsDataState();
  const periodPlaces = useMemo(() => buildPeriodPlaces(data, startDate, endDate), [data, endDate, startDate]);
  const places = useMemo(() => filterMapPlaces(periodPlaces, query), [periodPlaces, query]);
  const verificationTargets = useMemo(() => periodPlaces.map(createPlaceVerificationTarget), [periodPlaces]);
  const verificationStatuses = usePlaceVerificationStatuses(verificationTargets);
  const unresolvedPlaceCount = places.filter((place) => resolutionStatuses[place.id] === "unresolved").length;
  const unverifiedPlaceCount = places.filter((place) => verificationStatuses[place.verificationKey] === "unverified").length;

  return (
    <OtherTabShell className="other-map-workspace" title="지도">
      <PeriodSummaryBar
        actions={(<>
          <IconButton
            label={isPlaceFormOpen ? "장소 찾기 닫기" : "장소 찾기"}
            onClick={() => setIsPlaceFormOpen((current) => !current)}
            size="sm"
            tone="soft"
          >
            {isPlaceFormOpen ? <X aria-hidden size={16} /> : <Plus aria-hidden size={16} />}
          </IconButton>
          <IconButton
            label="지도와 검색 초기화"
            onClick={() => {
              setQuery("");
              setActivePlaceId(null);
              setExpandedPlaceIds(new Set());
              mapRef.current?.resetViewport();
            }}
            size="sm"
            tone="soft"
          ><RotateCcw aria-hidden size={15} /></IconButton>
        </>)}
        count={places.length}
        countUnit="곳"
        endDate={endDate}
        onOpenPeriod={() => setIsPeriodOpen(true)}
        startDate={startDate}
      />
      {isPlaceFormOpen ? (
        <div className="other-map-place-form">
          <PlaceSearchField onSelect={setSelectedPlace} selectedPlace={selectedPlace} />
        </div>
      ) : null}
      <label className="other-map-search ui-input-shell">
        <Search aria-hidden size={16} />
        <input aria-label="지도 기록 검색" placeholder="장소, 주소, 활동 검색" value={query} onChange={(event) => setQuery(event.target.value)} />
      </label>
      <div className="other-map-layout">
      <OtherMapCanvas
        onPlaceResolutionChange={setResolutionStatuses}
        onPlaceSelect={(placeId) => {
          setActivePlaceId(placeId);
          setExpandedPlaceIds((current) => new Set(current).add(placeId));
          placeCardRefs.current.get(placeId)?.scrollIntoView({ block: "nearest", inline: "nearest" });
        }}
        places={places}
        ref={mapRef}
        verificationStatuses={verificationStatuses}
      />
      <section className="other-map-list-panel" aria-label="기록 장소">
      <div className="other-map-status-summary" role="status">
        <span><MapPin aria-hidden size={14} /> 지도 표시 {places.length - unresolvedPlaceCount}곳</span>
        {unresolvedPlaceCount > 0 ? <span className="other-map-status-summary__warning" title={places.filter((place) => resolutionStatuses[place.id] === "unresolved").map((place) => place.name).join(", ")}><MapPinOff aria-hidden size={14} /> 좌표 확인 안 됨 {unresolvedPlaceCount}곳</span> : null}
        {unverifiedPlaceCount > 0 ? <span className="other-map-status-summary__warning"><CircleAlert aria-hidden size={14} /> NAVER 확인 안 됨 {unverifiedPlaceCount}곳</span> : null}
      </div>
      <div className="other-map-place-list">
        {places.map((place, index) => {
          const linkedPhotos = getPlacePhotos(place, data.lifePhotos);
          return <MapPlaceCard
            address={place.address}
            detailLines={place.records.map((record) => `${formatShortDate(record.date)} · ${record.label} · ${record.title}`)}
            index={index}
            isActive={activePlaceId === place.id}
            isExpanded={expandedPlaceIds.has(place.id)}
            key={place.id}
            name={place.name}
            notice={getPlaceVerificationNotice(verificationStatuses[place.verificationKey]) ?? (resolutionStatuses[place.id] === "unresolved" ? "지도 좌표를 확인할 수 없는 장소" : undefined)}
            onSelect={() => {
              setActivePlaceId(place.id);
              mapRef.current?.focusPlace(place.id);
              setExpandedPlaceIds((current) => toggleSetValue(current, place.id));
            }}
            onSelectDetail={(recordIndex) => {
              const record = place.records[recordIndex];
              if (record) router.push(createDayRecordHref(record.date, createRecordFocusId(record.targetType, record.targetId)));
            }}
            onShowPhotos={() => setPhotoViewerItems(linkedPhotos)}
            photoCount={linkedPhotos.length}
            setRef={(element) => {
              if (element) placeCardRefs.current.set(place.id, element);
              else placeCardRefs.current.delete(place.id);
            }}
          />;
        })}
      </div>
      </section>
      </div>
      {photoViewerItems.length > 0 ? (
        <SlideUpSheet className="life-day-detail-sheet" eyebrow="장소 사진" eyebrowSuffix={`${photoViewerItems.length}장`} onClose={() => setPhotoViewerItems([])}>
          <DayPhotoDetail isLoading={false} items={photoViewerItems.map(toDayPhotoItem)} />
        </SlideUpSheet>
      ) : null}
      <PeriodFilterSheet
        endDate={endDate}
        isOpen={isPeriodOpen}
        onClose={() => setIsPeriodOpen(false)}
        onEndDateChange={setEndDate}
        onReset={() => { setStartDate(""); setEndDate(""); }}
        onStartDateChange={setStartDate}
        startDate={startDate}
      />
    </OtherTabShell>
  );
}

function filterMapPlaces(places: OtherMapPlace[], query: string) {
  const normalizedQuery = query.trim().toLocaleLowerCase("ko-KR");
  if (!normalizedQuery) return places;
  return places.filter((place) => [
    place.name,
    place.address,
    ...place.records.flatMap((record) => [record.title, record.label, record.date]),
  ].some((value) => value?.toLocaleLowerCase("ko-KR").includes(normalizedQuery)));
}

function toggleSetValue(current: Set<string>, value: string) {
  const next = new Set(current);
  if (next.has(value)) next.delete(value);
  else next.add(value);
  return next;
}

function buildPeriodPlaces(data: ReturnType<typeof useRecordsDataState>["data"], startDate: string, endDate: string) {
  const inPeriod = (date: string) => (!startDate || date >= startDate) && (!endDate || date <= endDate);
  const places: OtherMapPlace[] = [];

  data.events.filter((event) => inPeriod(event.date) && event.place).forEach((event) => places.push({ ...event.place!, id: `event-${event.id}`, records: [{ date: event.date, label: "이벤트", targetId: event.id, targetType: "event", title: event.title }], verificationKey: getPlaceVerificationKey(event.place!) }));
  data.tasks.filter((task) => inPeriod(task.scheduledDate) && task.place).forEach((task) => places.push({ ...task.place!, id: `task-${task.id}`, records: [{ date: task.scheduledDate, label: "할 일", targetId: task.id, targetType: "todo", title: task.title }], verificationKey: getPlaceVerificationKey(task.place!) }));
  data.activities.filter((activity) => inPeriod(activity.date)).forEach((activity) => {
    const record = [{ date: activity.date, label: "활동", targetId: activity.id, targetType: "activity" as const, title: activity.title }];
    const linkedPhotoPlace = data.lifePhotos.find((photo) => photo.linkedTargetType === "activity" && photo.linkedTargetId === activity.id && typeof photo.latitude === "number" && typeof photo.longitude === "number");
    if (activity.placeName) {
      const place = { address: activity.placeAddress, latitude: activity.placeLatitude ?? linkedPhotoPlace?.latitude, longitude: activity.placeLongitude ?? linkedPhotoPlace?.longitude, name: activity.placeName, providerName: activity.placeProviderName, providerPlaceId: activity.placeProviderId };
      places.push({ ...place, id: `activity-${activity.id}`, records: record, verificationKey: getPlaceVerificationKey(place) });
    }
    if (activity.startPlaceName) {
      const place = { address: activity.startPlaceAddress, latitude: activity.startPlaceLatitude, longitude: activity.startPlaceLongitude, name: activity.startPlaceName, providerName: activity.startPlaceProviderName, providerPlaceId: activity.startPlaceProviderId };
      places.push({ ...place, id: `activity-start-${activity.id}`, records: record, verificationKey: getPlaceVerificationKey(place) });
    }
    if (activity.endPlaceName) {
      const place = { address: activity.endPlaceAddress, latitude: activity.endPlaceLatitude, longitude: activity.endPlaceLongitude, name: activity.endPlaceName, providerName: activity.endPlaceProviderName, providerPlaceId: activity.endPlaceProviderId };
      places.push({ ...place, id: `activity-end-${activity.id}`, records: record, verificationKey: getPlaceVerificationKey(place) });
    }
  });

  const grouped = new Map<string, OtherMapPlace>();
  places.forEach((place) => {
    const key = place.address?.trim().toLowerCase() || `${place.latitude ?? ""},${place.longitude ?? ""}|${place.name.trim().toLowerCase()}`;
    const existing = grouped.get(key);
    if (existing) existing.records.push(...place.records);
    else grouped.set(key, place);
  });
  return [...grouped.values()];
}

function getPlacePhotos(place: OtherMapPlace, photos: LifePhotoRecord[]) {
  return photos.filter((photo) => {
    const matchesTarget = photo.linkedTargetId && place.records.some((record) => record.targetId === photo.linkedTargetId && record.targetType === photo.linkedTargetType);
    const matchesCoordinates = typeof photo.latitude === "number" && typeof photo.longitude === "number" && typeof place.latitude === "number" && typeof place.longitude === "number"
      && Math.abs(photo.latitude - place.latitude) < 0.00015 && Math.abs(photo.longitude - place.longitude) < 0.00015;
    return Boolean(matchesTarget || matchesCoordinates);
  });
}
