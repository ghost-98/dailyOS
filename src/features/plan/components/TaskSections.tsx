"use client";

import { useState, type CSSProperties } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { SkeletonRows } from "@/components/ui/Skeleton";
import { confirmAction } from "@/lib/actionGuards";
import { addDays } from "@/features/calendar/dateUtils";
import { WEEKDAY_LABELS, compareTasks, isOpen } from "@/features/plan/planLogic";
import type { TaskItem, TaskStatus } from "@/types/domain";
import { TaskList, type TaskRowProps } from "@/features/plan/components/TaskRow";

export function TodayCard({ focusIds = [], isLoading, taskRowProps, tasks }: { focusIds?: string[]; isLoading: boolean; taskRowProps: TaskRowProps; tasks: TaskItem[] }) {
  const [showDone, setShowDone] = useState(false);
  const open = tasks.filter(isOpen);
  // 오늘의 집중으로 고른 일은 위 카드에 있으니 목록에서는 뺀다(개수·진행률은 그대로 센다).
  const listed = open.filter((task) => !focusIds.includes(task.id));
  const done = tasks.filter((task) => !isOpen(task));
  const doneCount = done.filter((task) => task.status === "done").length;
  const skippedCount = done.length - doneCount;
  const timed = listed.filter((task) => task.startTime).sort((a, b) => (a.startTime ?? "").localeCompare(b.startTime ?? ""));
  const anytime = listed.filter((task) => !task.startTime);
  const percent = tasks.length ? Math.round((done.length / tasks.length) * 100) : 0;

  return (
    <section className="os-card plan-today">
      {tasks.length ? (
        <div className="plan-today__head">
          <strong>{open.length ? `남은 일 ${open.length}개` : "모두 끝냈어요"}</strong>
          <span className="plan-ring" style={{ "--ring": `${percent * 3.6}deg` } as CSSProperties} aria-label={`${tasks.length}개 중 ${done.length}개 완료`}>
            <b>{done.length}<small>/{tasks.length}</small></b>
          </span>
        </div>
      ) : null}
      {isLoading && tasks.length === 0 ? <SkeletonRows count={3} /> : null}
      {!isLoading && tasks.length === 0 ? (
        <div className="plan-empty"><strong>오늘 할 일이 없어요</strong></div>
      ) : null}
            {timed.length ? <><span className="os-subhead">시간 정해진 일</span><TaskList tasks={timed} {...taskRowProps} /></> : null}
      {anytime.length ? <>{timed.length ? <span className="os-subhead">언제든</span> : null}<TaskList tasks={anytime} {...taskRowProps} /></> : null}
      {done.length ? (
        <>
          <button className="os-more-btn os-more-btn--plain" onClick={() => setShowDone((value) => !value)} type="button">
            {[doneCount ? `완료 ${doneCount}` : "", skippedCount ? `안 함 ${skippedCount}` : ""].filter(Boolean).join(" · ")} {showDone ? <ChevronUp aria-hidden size={14} /> : <ChevronDown aria-hidden size={14} />}
          </button>
          {showDone ? <TaskList tasks={done} {...taskRowProps} /> : null}
        </>
      ) : null}
    </section>
  );
}

export function OverdueCard({ onReschedule, onSetStatus, overdue, taskRowProps, today }: { onReschedule: (task: TaskItem, date: string) => Promise<void>; onSetStatus: (task: TaskItem, status: TaskStatus) => Promise<void>; overdue: TaskItem[]; taskRowProps: TaskRowProps; today: string }) {
  const [isExpanded, setIsExpanded] = useState(false);
  // 밀린 일은 오늘 할 일을 가리지 않게 한 줄로 접어 두고, 펼치면 최근에 밀린 것부터 보여 준다.
  const sorted = [...overdue].sort((a, b) => (b.dueDate ?? b.scheduledDate).localeCompare(a.dueDate ?? a.scheduledDate));
  const moveAll = () => {
    if (overdue.length > 3 && !confirmAction(`밀린 할 일 ${overdue.length}개를 모두 오늘로 옮길까요?`)) return;
    void Promise.all(overdue.map((task) => onReschedule(task, today)));
  };
  // 더 이상 안 할 일은 지우지 않고 '안 함'으로 정리한다. 기록은 남고 오늘 화면에서는 빠진다.
  const skipAll = () => {
    if (!confirmAction(`밀린 할 일 ${overdue.length}개를 모두 '안 함'으로 정리할까요? 지우지 않고 전체 탭에 남아요.`)) return;
    void Promise.all(overdue.map((task) => onSetStatus(task, "skipped")));
  };
  return (
    <section className="os-card os-card--quiet">
      <div className="os-card__head">
        <button aria-expanded={isExpanded} className="plan-overdue__toggle" onClick={() => setIsExpanded((value) => !value)} type="button">
          밀린 할 일 <span className="os-count">{overdue.length}</span>
          {isExpanded ? <ChevronUp aria-hidden size={14} /> : <ChevronDown aria-hidden size={14} />}
        </button>
        <span className="os-head-actions">
          <button className="os-text-btn" onClick={moveAll} type="button">모두 오늘로</button>
          {isExpanded ? <button className="os-text-btn os-text-btn--muted" onClick={skipAll} type="button">모두 안 함</button> : null}
        </span>
      </div>
      {isExpanded ? <TaskList tasks={sorted} {...taskRowProps} /> : null}
    </section>
  );
}

type AllFilter = "open" | "done" | "skipped";

/** 전체 할 일: 상태별로 걸러 날짜 순으로 본다. 남은 일은 가까운 날부터, 끝낸 일은 최근 것부터. */
export function AllTasks({ rootTasks, taskRowProps, today }: { rootTasks: TaskItem[]; taskRowProps: TaskRowProps; today: string }) {
  const [filter, setFilter] = useState<AllFilter>("open");
  const [limit, setLimit] = useState(60);
  const counts = {
    open: rootTasks.filter(isOpen).length,
    done: rootTasks.filter((task) => task.status === "done").length,
    skipped: rootTasks.filter((task) => task.status === "skipped").length,
  };
  const items = rootTasks
    .filter((task) => (filter === "open" ? isOpen(task) : task.status === filter))
    .sort((a, b) => (filter === "open" ? a.scheduledDate.localeCompare(b.scheduledDate) : b.scheduledDate.localeCompare(a.scheduledDate)) || compareTasks(a, b));
  const groups: Array<{ date: string; items: TaskItem[] }> = [];
  for (const task of items.slice(0, limit)) {
    const last = groups[groups.length - 1];
    if (last && last.date === task.scheduledDate) last.items.push(task);
    else groups.push({ date: task.scheduledDate, items: [task] });
  }
  const dayLabel = (date: string) => {
    const day = new Date(`${date}T00:00:00`);
    const base = `${day.getMonth() + 1}/${day.getDate()} ${WEEKDAY_LABELS[day.getDay()]}`;
    if (date === today) return `오늘 · ${base}`;
    if (date === addDays(today, 1)) return `내일 · ${base}`;
    if (date === addDays(today, -1)) return `어제 · ${base}`;
    return date.slice(0, 4) === today.slice(0, 4) ? base : `${date.slice(0, 4)}년 ${base}`;
  };
  return (
    <div className="os-stack">
      <div className="os-chip-row" role="radiogroup" aria-label="상태">
        {([["open", "남은 일"], ["done", "완료"], ["skipped", "안 함"]] as const).map(([key, label]) => (
          <button aria-checked={filter === key} className={filter === key ? "os-chip os-chip--active" : "os-chip"} key={key} onClick={() => { setFilter(key); setLimit(60); }} role="radio" type="button">{label} {counts[key]}</button>
        ))}
      </div>
      {groups.length === 0 ? <div className="os-card"><div className="plan-empty"><strong>{filter === "open" ? "남은 할 일이 없어요" : filter === "done" ? "아직 완료한 일이 없어요" : "안 함으로 둔 일이 없어요"}</strong></div></div> : (
        <section className="os-card">
          {groups.map((group) => (
            <div className="plan-group" key={group.date}>
              <span className={group.date < today && filter === "open" ? "os-subhead os-subhead--warn" : "os-subhead"}>{dayLabel(group.date)}</span>
              <TaskList tasks={group.items} {...taskRowProps} hideDate />
            </div>
          ))}
          {items.length > limit ? <button className="os-more-btn" onClick={() => setLimit((value) => value + 60)} type="button">더 보기 ({items.length - limit}개)</button> : null}
        </section>
      )}
    </div>
  );
}

export function Upcoming({ rootTasks, taskRowProps, today }: { rootTasks: TaskItem[]; taskRowProps: TaskRowProps; today: string }) {
  const days = Array.from({ length: 14 }, (_, index) => addDays(today, index + 1));
  const later = rootTasks.filter((task) => isOpen(task) && task.scheduledDate > days[days.length - 1]).sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
  const groups = days.map((date) => ({ date, items: rootTasks.filter((task) => task.scheduledDate === date).sort(compareTasks) })).filter((group) => group.items.length > 0);
  if (groups.length === 0 && later.length === 0) {
    return <div className="os-card"><div className="plan-empty"><strong>앞으로 2주가 비어 있어요</strong><span>‘다음 주 월요일 회의’처럼 날짜를 넣어 적으면 여기에 쌓여요.</span></div></div>;
  }
  const relative = (date: string, index: number) => {
    const day = new Date(`${date}T00:00:00`);
    const base = `${day.getMonth() + 1}/${day.getDate()} ${WEEKDAY_LABELS[day.getDay()]}`;
    return index === 1 ? `내일 · ${base}` : index === 2 ? `모레 · ${base}` : base;
  };
  return (
    <section className="os-card plan-upcoming">
      {groups.map((group) => {
        const index = days.indexOf(group.date) + 1;
        const minutes = group.items.reduce((sum, task) => sum + (task.estimateMinutes ?? 0), 0);
        return (
          <div className="plan-upcoming__day" key={group.date}>
            <div className="plan-upcoming__label"><strong>{relative(group.date, index)}</strong><span className="os-muted">{group.items.length}개{minutes ? ` · 약 ${minutes}분` : ""}</span></div>
            <TaskList tasks={group.items} {...taskRowProps} hideDate />
          </div>
        );
      })}
      {later.length > 0 ? (
        <div className="plan-upcoming__day">
          <div className="plan-upcoming__label"><strong>그 이후</strong><span className="os-muted">{later.length}개</span></div>
          <TaskList tasks={later} {...taskRowProps} />
        </div>
      ) : null}
    </section>
  );
}
