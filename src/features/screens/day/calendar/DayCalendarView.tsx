"use client";

import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { MobileCalendarFrame } from "@/features/screens/day/calendar/components/MobileCalendarFrame";
import { MonthCalendar } from "@/features/screens/day/calendar/components/MonthCalendar";
import { LifeCalendarDayPanel as DayCalendarPanel } from "@/features/screens/day/DayCalendarPanel";
import type { EventType, TaskItem } from "@/types/domain";
import { useCalendarResources } from "@/features/screens/day/calendar/hooks/useCalendarResources";
import {
  createEventTimelineItem,
  createExternalTimelineItem,
  createTaskTimelineItem,
  getCategories,
  getTimelineSortTitle,
  getTimelineTypeOrder,
  summarizeDay,
} from "@/features/calendar/calendarViewHelpers";
import { formatDateKey, formatFullDate, getMonthDays, isDateInRange } from "@/features/calendar/dateUtils";
import type { CalendarCategory, DayTimelineItem, ExternalCalendarItem } from "@/features/calendar/types";
import type { DayItemActions } from "@/features/screens/day/dayDetailTypes";
import type { CalendarEvent } from "@/features/calendar/data";
type CalendarViewProps = {
  allowedTypes?: EventType[];
  defaultSelectedDate?: string | null;
  events?: CalendarEvent[];
  externalItems?: ExternalCalendarItem[];
  initialFocusId?: string;
  tasks?: TaskItem[];
  dayActions?: DayItemActions;
  /** 선택한 날짜 위에 붙는 빠른 입력·체크인 영역 */
  renderDayTop?: (date: string) => ReactNode;
  /** 선택한 날짜 아래에 붙는 영역(작년 오늘 등) */
  renderDayBottom?: (date: string) => ReactNode;
};

export function DayCalendarView(props: CalendarViewProps) {
  return <CalendarViewContent {...props} />;
}

function CalendarViewContent({
  allowedTypes,
  defaultSelectedDate = null,
  events: controlledEvents,
  externalItems = [],
  initialFocusId,
  tasks: controlledTasks,
  dayActions,
  renderDayTop,
  renderDayBottom,
}: CalendarViewProps) {
  const categories = useMemo(() => getCategories(allowedTypes), [allowedTypes]);
  const { events: loadedEvents, isLoading, setTasks, tasks: loadedTasks } = useCalendarResources();
  const events = controlledEvents ?? loadedEvents;
  const tasks = controlledTasks ?? loadedTasks;
  const [currentMonth, setCurrentMonth] = useState(() => defaultSelectedDate
    ? new Date(`${defaultSelectedDate}T00:00:00`) : new Date());
  const [selectedDate, setSelectedDate] = useState<string | null>(defaultSelectedDate);
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);

  const todayKey = useMemo(() => formatDateKey(new Date()), []);
  const activeDate = selectedDate ?? defaultSelectedDate ?? todayKey;
  const visibleEvents = useMemo(() => events.filter((event) => categories.includes(event.type as CalendarCategory)), [categories, events]);
  const monthDays = getMonthDays(currentMonth.getFullYear(), currentMonth.getMonth());
  const selectedEvents = useMemo(() => visibleEvents.filter((event) => isDateInRange(activeDate, event.date, event.endDate) && event.type === "event"), [activeDate, visibleEvents]);
  const selectedTasks = useMemo(() => tasks.filter((task) => isDateInRange(activeDate, task.scheduledDate, task.dueDate)), [activeDate, tasks]);
  const selectedExternalItems = useMemo(() => externalItems.filter((item) => item.date === activeDate), [activeDate, externalItems]);
  const selectedTimelineItems = useMemo(
    () =>
      [
        ...selectedTasks.map((task) => createTaskTimelineItem(task)),
        ...selectedEvents.map((event) => createEventTimelineItem(event)),
        ...selectedExternalItems.map((external) => createExternalTimelineItem(external)),
      ].sort(compareTimelineItems),
    [selectedEvents, selectedExternalItems, selectedTasks],
  );
  const monthCalendarCounts = useMemo(() => {
    const counts = new Map<string, number>();
    monthDays.forEach((cell) => {
      if (!cell.date) return;
      const dayEvents = visibleEvents.filter((event) => isDateInRange(cell.date as string, event.date, event.endDate));
      const dayTasks = tasks.filter((task) => isDateInRange(cell.date as string, task.scheduledDate, task.dueDate));
      const dayExternalItems = externalItems.filter((item) => item.date === cell.date);
      counts.set(cell.date, summarizeDay(dayEvents, dayTasks, categories, dayExternalItems).totalCount);
    });
    return counts;
  }, [categories, externalItems, monthDays, tasks, visibleEvents]);

  const moveMonth = (direction: -1 | 1) => {
    setCurrentMonth((month) => {
      const nextMonth = new Date(month.getFullYear(), month.getMonth() + direction, 1);
      setSelectedDate(formatDateKey(nextMonth));
      return nextMonth;
    });
  };

  const toggleMobileCalendar = () => {
    setIsCalendarOpen((current) => !current);
  };

  const handleDateClick = (date: string) => {
    setSelectedDate(date);
    setIsCalendarOpen(true);
  };

  function moveDay(offset: -1 | 1) {
    const date = new Date(`${activeDate}T00:00:00`);
    date.setDate(date.getDate() + offset);
    setSelectedDate(formatDateKey(date));
    setCurrentMonth(date);
  }

  return (
    <div className="calendar-page">
      <div className="calendar-board--mobile-shell">
        <MobileCalendarFrame
          calendar={
            <MonthCalendar
              countsByDate={monthCalendarCounts}
              monthCursor={currentMonth}
              onNextMonth={() => moveMonth(1)}
              onPrevMonth={() => moveMonth(-1)}
              onSelectDate={handleDateClick}
              selectedDate={activeDate}
            />
          }
          dateLabel={formatFullDate(activeDate)}
          isCalendarOpen={isCalendarOpen}
          onNextDate={() => moveDay(1)}
          onPrevDate={() => moveDay(-1)}
          onToday={() => {
            setSelectedDate(todayKey);
            setCurrentMonth(new Date(`${todayKey}T00:00:00`));
          }}
          onToggleCalendar={toggleMobileCalendar}
        >
          <div className="record-plans-mobile__detail">
            {renderDayTop?.(activeDate)}
            <DayCalendarPanel
              actions={dayActions ? {
                ...dayActions,
                toggleTask: async (task) => {
                  await dayActions.toggleTask(task);
                  if (controlledTasks) return;
                  const isDone = task.status === "done";
                  setTasks((current) => current.map((item) => item.id === task.id ? {
                    ...item,
                    completedAt: isDone ? undefined : new Date().toISOString(),
                    status: isDone ? "todo" : "done",
                  } : item));
                },
              } : undefined}
              isLoading={isLoading}
              items={selectedTimelineItems}
              focusItemId={initialFocusId}
              selectedDate={activeDate}
            />
            {renderDayBottom?.(activeDate)}
          </div>
        </MobileCalendarFrame>
      </div>

    </div>
  );
}

function compareTimelineItems(first: DayTimelineItem, second: DayTimelineItem) {
  const timeOrder = first.sortMinutes - second.sortMinutes;
  if (timeOrder !== 0) return timeOrder;

  const firstIsPlan = first.type === "todo" || first.type === "event";
  const secondIsPlan = second.type === "todo" || second.type === "event";
  if (firstIsPlan && secondIsPlan) {
    const titleOrder = getTimelineSortTitle(first).localeCompare(getTimelineSortTitle(second), "ko");
    if (titleOrder !== 0) return titleOrder;
  }

  return getTimelineTypeOrder(first.type) - getTimelineTypeOrder(second.type) || getTimelineSortTitle(first).localeCompare(getTimelineSortTitle(second), "ko");
}
