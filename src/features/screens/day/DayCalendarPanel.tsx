"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Banknote, Bus, CalendarCheck2, Camera, ChevronDown, Dumbbell, Footprints, MapPin, NotebookPen, Pencil, Trash2, UsersRound, UtensilsCrossed } from "lucide-react";
import { DayInsightBar } from "@/features/screens/day/components/DayInsightBar";
import { DayDetailSheet } from "@/features/screens/day/details/DayDetailSheet";
import type { DayActivityItem, DayDetailView, DayFinanceItem, DayLogItem, DayItemActions, DayPhotoItem, DayWorkoutItem } from "@/features/screens/day/dayDetailTypes";
import { formatWon } from "@/features/records/format/recordFormatters";
import { parseCompanions } from "@/features/records/people/recordPeople";
import type { DayTimelineItem } from "@/features/calendar/types";
import { buildBoundaryTimelineRows, buildDayRouteStops, buildLinkedPhotoMap, buildStandalonePhotoGroups, formatTimelineRange, getDayWeightLabel, getFinanceTotals, getStandalonePhotoGroupSummary, getTimelineRowTitle, getTopValues, getUniqueCompanionCount, renderBoundaryRow } from "@/features/screens/day/dayPanelHelpers";

type LifeCalendarDayPanelProps = {
  actions?: DayItemActions;
  focusItemId?: string;
  isLoading: boolean;
  items: DayTimelineItem[];
  selectedDate: string;
};

export function LifeCalendarDayPanel({ actions, focusItemId, isLoading, items, selectedDate }: LifeCalendarDayPanelProps) {
  const router = useRouter();
  const [detailView, setDetailView] = useState<DayDetailView>(null);
  const [photoViewer, setPhotoViewer] = useState<{ items: DayPhotoItem[]; title: string } | null>(null);
  const [isTimelineOpen, setIsTimelineOpen] = useState(true);
  const [isActivityEditMode, setIsActivityEditMode] = useState(false);
  const [expandedBoundaryModes, setExpandedBoundaryModes] = useState<Record<"bedtime" | "wake", boolean>>({ bedtime: false, wake: false });
  const [expandedActivityIds, setExpandedActivityIds] = useState<Set<string>>(() => new Set());

  const activityItems = useMemo(
    () => items.filter((item): item is DayActivityItem => "external" in item && item.external.type === "activity"),
    [items],
  );
  const planItems = useMemo(
    () => items.filter((item): item is Extract<DayTimelineItem, { event: unknown } | { task: unknown }> => item.type === "event" || item.type === "todo"),
    [items],
  );
  const photoItems = useMemo(
    () => items.filter((item): item is DayPhotoItem => "external" in item && item.external.type === "photo"),
    [items],
  );
  const logItems = useMemo(
    () => items.filter((item): item is DayLogItem => "external" in item && item.external.type === "daily_log"),
    [items],
  );
  const workoutItems = useMemo(
    () => items.filter((item): item is DayWorkoutItem => "external" in item && item.external.type === "workout"),
    [items],
  );
  const routeStops = useMemo(() => buildDayRouteStops(items), [items]);
  const finance = useMemo(() => getFinanceTotals(items), [items]);
  const financeItems = useMemo(
    () => items.filter((item): item is DayFinanceItem => "external" in item && (item.external.type === "income" || item.external.type === "expense")),
    [items],
  );
  const linkedPhotosByActivityId = useMemo(() => buildLinkedPhotoMap(photoItems), [photoItems]);
  const standalonePhotoGroups = useMemo(() => buildStandalonePhotoGroups(photoItems), [photoItems]);
  const boundaryEntries = useMemo(() => {
    const wakeItems = activityItems.filter((item) => item.external.title === "기상").sort((left, right) => left.sortMinutes - right.sortMinutes || left.id.localeCompare(right.id));
    const bedtimeItems = activityItems.filter((item) => item.external.title === "취침").sort((left, right) => left.sortMinutes - right.sortMinutes || left.id.localeCompare(right.id));
    return {
      bedtime: bedtimeItems[bedtimeItems.length - 1] ?? null,
      wake: wakeItems[0] ?? null,
    };
  }, [activityItems]);
  const timelineWeightLabel = useMemo(() => getDayWeightLabel(items), [items]);
  const companionEntryCount = useMemo(
    () => getUniqueCompanionCount(activityItems),
    [activityItems],
  );
  const financeEntryCount = financeItems.length;
  const openBoundaryCreate = (mode: "bedtime" | "wake") => {
    router.push(`/m/record?create=${mode}&date=${encodeURIComponent(selectedDate)}`);
  };
  const timelineRows = useMemo(
    () => [
      ...buildBoundaryTimelineRows(boundaryEntries),
      ...activityItems
        .filter((item) => item.external.title !== "기상" && item.external.title !== "취침")
        .map((item) => ({ id: item.id, item, kind: "activity" as const, sortMinutes: item.sortMinutes, sortOrder: 1 })),
      ...items
        .filter((item): item is Extract<DayTimelineItem, { task: unknown }> => item.type === "todo" && item.task.status === "done")
        .map((item) => ({ id: item.id, item, kind: "task" as const, sortMinutes: item.sortMinutes, sortOrder: 1 })),
      ...workoutItems.map((item) => ({ id: item.id, item, kind: "workout" as const, sortMinutes: item.sortMinutes, sortOrder: 1 })),
      ...standalonePhotoGroups.map((group) => ({ group, id: group.id, kind: "photo" as const, sortMinutes: group.sortMinutes, sortOrder: 2 })),
    ].sort((left, right) => left.sortMinutes - right.sortMinutes || getTimelineRowTitle(left).localeCompare(getTimelineRowTitle(right), "ko") || left.sortOrder - right.sortOrder || left.id.localeCompare(right.id)),
    [activityItems, boundaryEntries, items, standalonePhotoGroups, workoutItems],
  );
  const companionCounts = useMemo(() => getTopValues(activityItems.flatMap((item) => parseCompanions(item.external.companions))).slice(0, 8), [activityItems]);
  const visiblePhotoItems = photoViewer?.items ?? photoItems;

  useEffect(() => {
    if (!focusItemId || isLoading) return;

    setIsTimelineOpen(true);
    if (focusItemId.startsWith("activity-")) {
      setExpandedActivityIds(new Set([focusItemId.slice("activity-".length)]));
    } else if (focusItemId.startsWith("todo-") && timelineRows.some((row) => row.id === focusItemId)) {
      setExpandedActivityIds(new Set([focusItemId]));
    } else if (focusItemId.startsWith("todo-")) {
      setDetailView("plans");
    } else if (focusItemId.startsWith("workout-")) {
      setExpandedActivityIds(new Set([focusItemId]));
    } else if (focusItemId.startsWith("event-")) {
      setDetailView("plans");
    } else if (focusItemId.startsWith("expense-") || focusItemId.startsWith("income-")) {
      setDetailView("finance");
    } else if (focusItemId.startsWith("daily-log-")) {
      setDetailView("logs");
    } else if (focusItemId.startsWith("photo-")) {
      const targetPhoto = photoItems.find((item) => item.id === focusItemId);
      if (targetPhoto) {
        setPhotoViewer({ items: [targetPhoto], title: targetPhoto.external.title });
        setDetailView("photos");
      }
    }

    const frame = window.requestAnimationFrame(() => {
      document.getElementById(`timeline-${focusItemId}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [focusItemId, isLoading, photoItems, timelineRows]);

  const dayInsightButtons = [
    { icon: CalendarCheck2, key: "plans" as const, label: "할 일·이벤트", count: planItems.length, onClick: () => setDetailView("plans") },
    { icon: Camera, key: "photos" as const, label: "사진 기억", count: photoItems.length, onClick: () => openPhotoViewer(photoItems, "사진 기억") },
    { icon: MapPin, key: "map" as const, label: "동선 지도", count: routeStops.length, onClick: () => setDetailView("map") },
    { icon: UsersRound, key: "companions" as const, label: "함께한 사람", count: companionEntryCount, onClick: () => setDetailView("companions") },
    { icon: Banknote, key: "finance" as const, label: "총 수입·지출", count: financeEntryCount, onClick: () => setDetailView("finance") },
    { icon: NotebookPen, key: "logs" as const, label: "하루 기록", count: logItems.length, onClick: () => setDetailView("logs") },
  ];

  const openPhotoViewer = (nextItems: DayPhotoItem[], title: string) => {
    setPhotoViewer({ items: nextItems, title });
    setDetailView("photos");
  };

  const closeDetail = () => {
    setDetailView(null);
    setPhotoViewer(null);
  };

  const toggleActivity = (activityId: string) => {
    setExpandedActivityIds((current) => {
      const next = new Set(current);
      if (next.has(activityId)) next.delete(activityId);
      else next.add(activityId);
      return next;
    });
  };

  const toggleTimeline = () => {
    if (isTimelineOpen) setIsActivityEditMode(false);
    setIsTimelineOpen((current) => !current);
  };

  const toggleBoundaryPlace = (mode: "bedtime" | "wake") => {
    setExpandedBoundaryModes((current) => ({ ...current, [mode]: !current[mode] }));
  };

  return (
    <div className="life-calendar-day-panel life-calendar-day-panel--mobile">
      <div className="life-calendar-day-panel__layout life-calendar-day-panel__layout--mobile">
        <DayInsightBar buttons={dayInsightButtons.map((button) => ({ ...button, active: detailView === button.key }))} />
        <section className={isTimelineOpen ? "life-calendar-day-card life-calendar-day-card--timeline life-calendar-day-card--expanded" : "life-calendar-day-card life-calendar-day-card--timeline life-calendar-day-card--collapsed"}>
          <div className="life-calendar-day-card__head life-calendar-day-card__head--toggle">
            <button className="life-calendar-day-card__title" onClick={toggleTimeline} type="button">
              <span>활동 타임라인</span>
              <span className="life-calendar-day-card__meta">
                <b>{activityItems.length}건</b>
                {timelineWeightLabel !== "- kg" && <span className="life-calendar-day-card__meta-value">체중 {timelineWeightLabel}</span>}
              </span>
            </button>
            <div className="life-calendar-day-card__controls">
              {isTimelineOpen && actions ? (
                <button
                  aria-label={isActivityEditMode ? "활동 편집 종료" : "활동 편집"}
                  aria-pressed={isActivityEditMode}
                  className={`life-calendar-day-card__control ${isActivityEditMode ? "life-calendar-day-card__control--active" : ""}`}
                  onClick={() => setIsActivityEditMode((current) => !current)}
                  type="button"
                >
                  <Pencil aria-hidden size={14} />
                </button>
              ) : null}
              <button
                aria-expanded={isTimelineOpen}
                aria-label={isTimelineOpen ? "활동 타임라인 접기" : "활동 타임라인 펼치기"}
                className="life-calendar-day-card__control"
                onClick={toggleTimeline}
                type="button"
              >
                <ChevronDown aria-hidden className={`life-calendar-day-card__chevron ${isTimelineOpen ? "life-calendar-day-card__chevron--open" : ""}`} size={16} />
              </button>
            </div>
          </div>
          {isTimelineOpen ? (
            <div className="life-calendar-day-timeline">
              {!isActivityEditMode && !timelineRows.some((row) => row.kind !== "boundary" || row.item) && (
                <p className="desktop-timeline-empty">{isLoading ? "불러오는 중…" : "활동 기록 없음"}</p>
              )}
              {timelineRows.length > 0 ? (
                timelineRows.map((row) => {
                  if (row.kind === "boundary") {
                    return renderBoundaryRow({
                      actions,
                      boundaryEntries,
                      isActivityEditMode,
                      isLoading,
                      mode: row.mode,
                      isPlaceExpanded: expandedBoundaryModes[row.mode],
                      onAdd: () => openBoundaryCreate(row.mode),
                      onDelete: () => {
                        if (row.item) void actions?.deleteActivity(row.item.external.id);
                      },
                      onEdit: () => {
                        if (row.item) router.push(`/m/record?edit=activity&id=${encodeURIComponent(row.item.external.id)}`);
                      },
                      onTogglePlace: () => toggleBoundaryPlace(row.mode),
                    });
                  }

                  if (row.kind === "activity") {
                    const item = row.item;
                    const linkedPhotos = linkedPhotosByActivityId.get(item.external.id) ?? [];
                    const isActivityOpen = expandedActivityIds.has(item.external.id);
                    return (
                      <article className={`life-calendar-day-timeline__item ${item.external.endTime ? "life-calendar-day-timeline__item--range" : ""}`.trim()} id={`timeline-${item.id}`} key={item.id}>
                        <div className="life-calendar-day-timeline__time">
                          <span>{formatTimelineRange(item.timeLabel, item.external.endTime)}</span>
                        </div>
                        <div className={`life-calendar-day-timeline__body ${isActivityOpen ? "life-calendar-day-timeline__body--expanded" : "life-calendar-day-timeline__body--collapsed"}`}>
                          <div className="life-calendar-day-item-heading">
                            <button
                              aria-expanded={isActivityOpen}
                              className="life-calendar-day-item-heading__toggle"
                              onClick={() => toggleActivity(item.external.id)}
                              type="button"
                            >
                              <span className="life-calendar-day-item-heading__summary">
                                {item.external.category ? <b className="life-calendar-day-activity-type">{item.external.category}</b> : null}
                                <strong>{item.external.title}</strong>
                              </span>
                            </button>
                            <div className="life-calendar-day-item-heading__side">
                              {linkedPhotos.length > 0 ? (
                                <button className="life-calendar-day-photo-badge life-calendar-day-photo-badge--inline" onClick={() => openPhotoViewer(linkedPhotos, item.external.title)} type="button">
                                  <Camera aria-hidden size={12} />
                                  {linkedPhotos.length}
                                </button>
                              ) : null}
                              {actions && isActivityEditMode ? <div className="life-calendar-day-item-actions">
                                <button aria-label="활동 수정" onClick={() => void actions.editActivity(item.external.id)} type="button"><Pencil aria-hidden size={14} /></button>
                                <button aria-label="활동 삭제" onClick={() => void actions.deleteActivity(item.external.id)} type="button"><Trash2 aria-hidden size={14} /></button>
                              </div> : null}
                            </div>
                          </div>
                          {isActivityOpen ? (
                            <div className="life-calendar-day-timeline__details">
                              {item.external.category === "이동" && (item.external.startPlaceName || item.external.endPlaceName || item.external.transportMode) ? (
                                <div className="life-calendar-day-timeline__movement">
                                  <div className="life-calendar-day-timeline__route">
                                    <span>{item.external.startPlaceName || "출발지 미지정"}</span>
                                    <ArrowRight aria-hidden size={13} />
                                    <span>{item.external.endPlaceName || "도착지 미지정"}</span>
                                  </div>
                                  {item.external.transportMode ? <p><Bus aria-hidden size={14} /> {item.external.transportMode}</p> : null}
                                </div>
                              ) : null}
                              {item.external.category !== "이동" && item.external.placeName ? <p><MapPin aria-hidden size={14} /> {item.external.placeName}</p> : null}
                              {item.external.companions ? <p><UsersRound aria-hidden size={14} /> {item.external.companions}</p> : null}
                              {item.external.food ? <p><UtensilsCrossed aria-hidden size={14} /> {item.external.food}</p> : null}
                              {item.external.amount ? <p><Banknote aria-hidden size={14} /> -{formatWon(Math.abs(item.external.amount))}</p> : null}
                              {item.external.memo ? <p><NotebookPen aria-hidden size={14} /> {item.external.memo}</p> : null}
                            </div>
                          ) : null}
                        </div>
                      </article>
                    );
                  }

                  if (row.kind === "task") {
                    const item = row.item;
                    const isTaskOpen = expandedActivityIds.has(item.id);
                    return (
                      <article className={`life-calendar-day-timeline__item life-calendar-day-timeline__item--task ${item.task.endTime ? "life-calendar-day-timeline__item--range" : ""}`.trim()} id={`timeline-${item.id}`} key={item.id}>
                        <div className="life-calendar-day-timeline__time">
                          <span>{formatTimelineRange(item.timeLabel, item.task.endTime)}</span>
                        </div>
                        <div className={`life-calendar-day-timeline__body ${isTaskOpen ? "life-calendar-day-timeline__body--expanded" : "life-calendar-day-timeline__body--collapsed"}`}>
                          <div className="life-calendar-day-item-heading">
                            <button
                              aria-expanded={isTaskOpen}
                              className="life-calendar-day-item-heading__toggle"
                              onClick={() => toggleActivity(item.id)}
                              type="button"
                            >
                              <span className="life-calendar-day-item-heading__summary">
                                <span className="life-calendar-day-source-icon life-calendar-day-source-icon--task" aria-label="할 일">
                                  <CalendarCheck2 aria-hidden size={12} />
                                </span>
                                <strong>{item.task.title}</strong>
                              </span>
                            </button>
                            <div className="life-calendar-day-item-heading__side">
                              {actions && isActivityEditMode ? <div className="life-calendar-day-item-actions">
                                <button aria-label="할 일 수정" onClick={() => void actions.editTask(item.task)} type="button"><Pencil aria-hidden size={14} /></button>
                                <button aria-label="할 일 삭제" onClick={() => void actions.deleteTask(item.task.id)} type="button"><Trash2 aria-hidden size={14} /></button>
                              </div> : null}
                            </div>
                          </div>
                          {isTaskOpen ? (
                            <div className="life-calendar-day-timeline__details">
                              {item.task.place?.name ? <p><MapPin aria-hidden size={14} /> {item.task.place.name}</p> : null}
                              {item.task.companions ? <p><UsersRound aria-hidden size={14} /> {item.task.companions}</p> : null}
                              {item.task.expenseAmount ? <p><Banknote aria-hidden size={14} /> -{formatWon(Math.abs(item.task.expenseAmount))}</p> : null}
                              {item.task.memo ? <p><NotebookPen aria-hidden size={14} /> {item.task.memo}</p> : null}
                            </div>
                          ) : null}
                        </div>
                      </article>
                    );
                  }

                  if (row.kind === "workout") {
                    const item = row.item;
                    const isWorkoutOpen = expandedActivityIds.has(item.id);
                    return (
                      <article className="life-calendar-day-timeline__item life-calendar-day-timeline__item--workout" id={`timeline-${item.id}`} key={item.id}>
                        <div className="life-calendar-day-timeline__time">
                          <span>{item.timeLabel}</span>
                        </div>
                        <div className={`life-calendar-day-timeline__body ${isWorkoutOpen ? "life-calendar-day-timeline__body--expanded" : "life-calendar-day-timeline__body--collapsed"}`}>
                          <div className="life-calendar-day-item-heading">
                            <button
                              aria-expanded={isWorkoutOpen}
                              className="life-calendar-day-item-heading__toggle"
                              onClick={() => toggleActivity(item.id)}
                              type="button"
                            >
                              <span className="life-calendar-day-item-heading__summary">
                                <span className="life-calendar-day-source-icon life-calendar-day-source-icon--workout" aria-label={item.external.category ?? "운동"}>
                                  <Footprints aria-hidden size={12} />
                                </span>
                                <strong>{item.external.title}</strong>
                              </span>
                            </button>
                            <div className="life-calendar-day-item-heading__side">
                              {actions && isActivityEditMode ? <div className="life-calendar-day-item-actions">
                                <button aria-label="운동 수정" onClick={() => void actions.editWorkout(item.external.id)} type="button"><Pencil aria-hidden size={14} /></button>
                                <button aria-label="운동 삭제" onClick={() => void actions.deleteWorkout(item.external.id)} type="button"><Trash2 aria-hidden size={14} /></button>
                              </div> : null}
                            </div>
                          </div>
                          {isWorkoutOpen ? (
                            <div className="life-calendar-day-timeline__details">
                              {item.external.meta ? <p><Dumbbell aria-hidden size={14} /> {item.external.meta}</p> : null}
                              {item.external.memo ? <p><NotebookPen aria-hidden size={14} /> {item.external.memo}</p> : null}
                            </div>
                          ) : null}
                        </div>
                      </article>
                    );
                  }

                  const group = row.group;
                  return (
                    <article className="life-calendar-day-timeline__item life-calendar-day-timeline__item--photo" key={group.id}>
                      <div className="life-calendar-day-timeline__time">
                        <span>{group.timeLabel}</span>
                        <div className="life-calendar-day-timeline__tags">
                          <button className="life-calendar-day-photo-badge" onClick={() => openPhotoViewer(group.items, `${group.timeLabel} 사진`)} type="button">
                            <Camera aria-hidden size={12} />
                            {group.items.length}
                          </button>
                        </div>
                      </div>
                      <div className="life-calendar-day-timeline__body">
                        <strong>날짜에 연결된 사진</strong>
                        <p>{getStandalonePhotoGroupSummary(group)}</p>
                      </div>
                    </article>
                  );
                })
              ) : (
                <div className="life-calendar-db-empty life-calendar-day-timeline__empty">{isLoading ? "기록 불러오는 중..." : "이 날 저장된 활동 기록이 아직 없어요."}</div>
              )}
            </div>
          ) : null}
        </section>
      </div>

      <DayDetailSheet
        actions={actions}
        companionCounts={companionCounts}
        finance={finance}
        financeItems={financeItems}
        focusItemId={focusItemId}
        financeEntryCount={financeEntryCount}
        isLoading={isLoading}
        logItems={logItems}
        planItems={planItems}
        photoTitle={photoViewer?.title ?? "사진 기억"}
        photoViewerItems={visiblePhotoItems}
        routeStops={routeStops}
        view={detailView}
        onClose={closeDetail}
        onOpenPhotos={openPhotoViewer}
      />
    </div>
  );
}
