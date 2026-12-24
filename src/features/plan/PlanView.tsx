"use client";

import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import Link from "next/link";
import { CalendarClock, Check, ChevronDown, ChevronUp, Flag, ListChecks, Minus, Plus, Repeat, Trash2 } from "lucide-react";
import { SkeletonRows } from "@/components/ui/Skeleton";
import { showErrorToast, showToast } from "@/components/ui/Toast";
import { confirmAction } from "@/lib/actionGuards";
import { formatDateKey } from "@/features/calendar/dateUtils";
import { parseQuickCapture } from "@/features/capture/parseQuickCapture";
import { habitLogTable, habitTable, projectTable } from "@/features/data/planning/api";
import { useRecordsDataState } from "@/features/records/state/useRecordsDataState";
import { RECURRENCE_LABELS, WEEKDAY_LABELS, buildNextRecurringTask, compareTasks, habitRate, habitStreak, isHabitScheduled, isOpen } from "@/features/plan/planLogic";
import { addDays } from "@/features/workout/workoutMetrics";
import { dateRange, isAutoHabitLog, mergeHabitLogs } from "@/features/links/recordLinks";
import type { HabitLogRecord, HabitRecord, ProjectRecord, TaskItem, TaskPriority, TaskRecurrence, TaskStatus } from "@/types/domain";

type Tab = "today" | "upcoming" | "all" | "projects" | "habits";
type Mutations = ReturnType<typeof useRecordsDataState>["mutations"];

export function PlanView() {
  const { data, isLoading, mutations } = useRecordsDataState();
  // 캐시에 있으면 첫 그림부터 채워서 탭 이동 때 빈 화면이 번쩍이지 않게 한다.
  const [projects, setProjects] = useState<ProjectRecord[]>(() => projectTable.peek() ?? []);
  const [habits, setHabits] = useState<HabitRecord[]>(() => habitTable.peek() ?? []);
  const [habitLogs, setHabitLogs] = useState<HabitLogRecord[]>(() => habitLogTable.peek() ?? []);
  const [tab, setTab] = useState<Tab>("today");
  const [projectFilter, setProjectFilter] = useState<string | null>(null);
  const today = formatDateKey(new Date());

  const loadPlanning = useCallback(async () => {
    try {
      const [nextProjects, nextHabits, nextLogs] = await Promise.all([projectTable.list(), habitTable.list(), habitLogTable.list()]);
      setProjects(nextProjects);
      setHabits(nextHabits);
      setHabitLogs(nextLogs);
    } catch (error) {
      console.error("Failed to load planning data", error);
    }
  }, []);
  useEffect(() => { void loadPlanning(); }, [loadPlanning]);
  // 직접 체크 + 이름이 맞는 운동·활동·하루기록으로 자동 달성(저장하지 않는 계산값)
  const effectiveLogs = useMemo(
    () => mergeHabitLogs(habits, habitLogs, { activities: data.activities, dailyLogs: data.dailyLogs, workouts: data.workouts }, dateRange(today, 60)),
    [data.activities, data.dailyLogs, data.workouts, habitLogs, habits, today],
  );

  const rootTasks = useMemo(() => data.tasks.filter((task) => !task.parentTaskId), [data.tasks]);
  const subtasksByParent = useMemo(() => {
    const map = new Map<string, TaskItem[]>();
    for (const task of data.tasks) if (task.parentTaskId) map.set(task.parentTaskId, [...(map.get(task.parentTaskId) ?? []), task]);
    return map;
  }, [data.tasks]);

  const toggle = async (task: TaskItem) => {
    // 안 함으로 둔 일을 누르면 다시 남은 일로 되돌린다.
    if (task.status === "skipped") {
      await setStatus(task, "todo");
      return;
    }
    const willComplete = task.status !== "done";
    try {
      await mutations.updateTask({ ...task, status: willComplete ? "done" : "todo", completedAt: willComplete ? new Date().toISOString() : undefined });
      if (willComplete && task.recurrence) {
        // 반복 할 일: 다음 회차를 만들되 이미 같은 날 회차가 있으면 건너뛴다.
        const next = buildNextRecurringTask(task);
        const duplicate = next && data.tasks.some((item) => item.title === next.title && item.scheduledDate === next.scheduledDate && item.recurrence === next.recurrence);
        if (next && !duplicate) {
          await mutations.createTask(next);
          showToast(`완료! 다음 회차: ${next.scheduledDate.slice(5).replace("-", "/")}`);
          return;
        }
      }
      if (willComplete) showToast({ message: `"${task.title}" 완료`, actionLabel: "되돌리기", onAction: () => mutations.updateTask({ ...task }) });
    } catch (error) {
      showErrorToast(error);
    }
  };

  /** 남은 일 · 완료 · 안 함 사이를 오간다. 안 함도 지우지 않고 기록으로 남는다. */
  const setStatus = async (task: TaskItem, status: TaskStatus) => {
    if (status === "done") return toggle({ ...task, status: "todo" });
    try {
      await mutations.updateTask({ ...task, status, completedAt: status === "skipped" ? new Date().toISOString() : undefined });
      if (status === "skipped") showToast({ message: `"${task.title}" 안 함으로 남겼어요`, actionLabel: "되돌리기", onAction: () => mutations.updateTask({ ...task }) });
    } catch (error) {
      showErrorToast(error, status === "skipped" ? "안 함으로 바꾸지 못했어요. DB 갱신(supabase/patch.sql)이 필요할 수 있어요." : undefined);
    }
  };

  const reschedule = async (task: TaskItem, date: string) => {
    try {
      await mutations.updateTask({ ...task, scheduledDate: date, dueDate: task.dueDate && task.dueDate < date ? undefined : task.dueDate, deferredCount: task.deferredCount + (date > task.scheduledDate ? 1 : 0) });
    } catch (error) {
      showErrorToast(error);
    }
  };

  const filtered = (tasks: TaskItem[]) => (projectFilter ? tasks.filter((task) => task.projectId === projectFilter) : tasks);
  const overdue = filtered(rootTasks.filter((task) => isOpen(task) && (task.dueDate ?? task.scheduledDate) < today)).sort(compareTasks);
  const todayTasks = filtered(rootTasks.filter((task) => task.scheduledDate <= today && (task.dueDate ?? task.scheduledDate) >= today)).filter((task) => isOpen(task) || task.completedAt?.slice(0, 10) === today || task.scheduledDate === today).sort(compareTasks);
  const todayHabits = habits.filter((habit) => !habit.isArchived && isHabitScheduled(habit, today));

  const taskRowProps = { mutations, onReschedule: reschedule, onSetStatus: setStatus, onToggle: toggle, projects, subtasksByParent, today };

  return (
    <div className="life-page">
      <div className="os-page">
        <TaskQuickAdd mutations={mutations} projectId={projectFilter ?? undefined} today={today} />

        <div className="os-seg os-seg--wide" role="tablist" aria-label="계획 보기">
          {([["today", "오늘"], ["upcoming", "예정"], ["all", "전체"], ["projects", "프로젝트"], ["habits", "습관"]] as const).map(([key, label]) => (
            <button aria-selected={tab === key} className={tab === key ? "os-seg__item os-seg__item--active" : "os-seg__item"} key={key} onClick={() => setTab(key)} role="tab" type="button">{label}</button>
          ))}
        </div>

        {projects.length > 0 && (tab === "today" || tab === "upcoming" || tab === "all") ? (
          <div className="os-chip-row" aria-label="프로젝트 필터">
            <button className={projectFilter === null ? "os-chip os-chip--active" : "os-chip"} onClick={() => setProjectFilter(null)} type="button">전체</button>
            {projects.filter((project) => project.status === "active").map((project) => (
              <button className={projectFilter === project.id ? "os-chip os-chip--active" : "os-chip"} key={project.id} onClick={() => setProjectFilter(project.id)} type="button">{project.name}</button>
            ))}
          </div>
        ) : null}

        {tab === "today" ? (
          <>
            <TodayCard isLoading={isLoading} taskRowProps={taskRowProps} tasks={todayTasks} />
            {todayHabits.length > 0 ? (
              <section className="os-card">
                <div className="os-card__head"><strong>오늘의 습관</strong><span className="os-muted">{todayHabits.filter((habit) => effectiveLogs.some((log) => log.habitId === habit.id && log.date === today)).length}/{todayHabits.length}</span></div>
                <div className="os-chip-row">
                  {todayHabits.map((habit) => {
                    const log = effectiveLogs.find((item) => item.habitId === habit.id && item.date === today);
                    const done = Boolean(log);
                    return (
                      <button aria-pressed={done} className={done ? "os-chip os-chip--active" : "os-chip"} key={habit.id} onClick={() => void toggleHabit(habit, today, effectiveLogs, setHabitLogs)} title={isAutoHabitLog(log) ? `${log?.memo}으로 자동 달성` : undefined} type="button">
                        {done ? <Check aria-hidden size={12} /> : null} {habit.icon ? `${habit.icon} ` : ""}{habit.name}{isAutoHabitLog(log) ? <small className="os-auto-tag">자동</small> : null}
                      </button>
                    );
                  })}
                </div>
              </section>
            ) : null}
            {overdue.length > 0 ? <OverdueCard onReschedule={reschedule} onSetStatus={setStatus} overdue={overdue} taskRowProps={taskRowProps} today={today} /> : null}
          </>
        ) : null}

        {tab === "upcoming" ? <Upcoming rootTasks={filtered(rootTasks)} taskRowProps={taskRowProps} today={today} /> : null}

        {tab === "all" ? <AllTasks rootTasks={filtered(rootTasks)} taskRowProps={taskRowProps} today={today} /> : null}

        {tab === "projects" ? <ProjectBoard projects={projects} rootTasks={rootTasks} setProjects={setProjects} taskRowProps={taskRowProps} /> : null}

        {tab === "habits" ? <HabitBoard habitLogs={effectiveLogs} habits={habits} setHabitLogs={setHabitLogs} setHabits={setHabits} today={today} /> : null}
      </div>
    </div>
  );
}

type TaskRowProps = {
  mutations: Mutations;
  onReschedule: (task: TaskItem, date: string) => Promise<void>;
  onSetStatus: (task: TaskItem, status: TaskStatus) => Promise<void>;
  onToggle: (task: TaskItem) => Promise<void>;
  projects: ProjectRecord[];
  subtasksByParent: Map<string, TaskItem[]>;
  today: string;
  /** 날짜별로 묶인 목록에서는 줄마다 날짜를 다시 쓰지 않는다. */
  hideDate?: boolean;
};

function TaskQuickAdd({ mutations, projectId, today }: { mutations: Mutations; projectId?: string; today: string }) {
  const [text, setText] = useState("");
  const add = async () => {
    const value = text.trim();
    if (!value) return;
    const draft = parseQuickCapture(`할일: ${value}`, today);
    try {
      await mutations.createTask({
        id: `task-${Date.now()}`,
        title: draft.title || value,
        status: "todo",
        priority: /!|중요|급/.test(value) ? "high" : "normal",
        scheduledDate: draft.date,
        startTime: draft.startTime,
        endTime: draft.endTime,
        isAllDay: !draft.startTime,
        deferredCount: 0,
        expenseAmount: draft.amount,
        companions: draft.companions.join(", ") || undefined,
        projectId,
      });
      setText("");
      showToast(`할 일을 추가했어요${draft.date !== today ? ` (${draft.date.slice(5).replace("-", "/")})` : ""}.`);
    } catch (error) {
      showErrorToast(error);
    }
  };
  return (
    <div className="quick-capture">
      <div className="quick-capture__field">
        <ListChecks aria-hidden className="quick-capture__icon" size={16} />
        <input aria-label="할 일 추가" enterKeyHint="done" onChange={(event) => setText(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.nativeEvent.isComposing) { event.preventDefault(); void add(); } }} placeholder="할 일 추가 · 예: 내일 3시 보고서 제출 !" value={text} />
        {text.trim() ? <button aria-label="추가" className="quick-capture__button" onClick={() => void add()} type="button"><Plus aria-hidden size={16} /></button> : null}
      </div>
    </div>
  );
}

function TaskList({ tasks, ...props }: TaskRowProps & { tasks: TaskItem[] }) {
  if (tasks.length === 0) return null;
  return <ul className="os-list os-list--tight">{tasks.map((task) => <TaskRow key={task.id} task={task} {...props} />)}</ul>;
}

function TaskRow({ hideDate, mutations, onReschedule, onSetStatus, onToggle, projects, subtasksByParent, task, today }: TaskRowProps & { task: TaskItem }) {
  const [isOpenDetail, setIsOpenDetail] = useState(false);
  const [subtaskTitle, setSubtaskTitle] = useState("");
  const subtasks = subtasksByParent.get(task.id) ?? [];
  const project = projects.find((item) => item.id === task.projectId);
  const done = task.status === "done";
  const skipped = task.status === "skipped";

  const patch = async (changes: Partial<TaskItem>) => {
    try {
      await mutations.updateTask({ ...task, ...changes });
    } catch (error) {
      showErrorToast(error, "변경을 저장하지 못했어요. 프로젝트·반복은 DB 갱신(supabase/patch.sql)이 필요합니다.");
    }
  };

  const addSubtask = async () => {
    const title = subtaskTitle.trim();
    if (!title) return;
    try {
      await mutations.createTask({ id: `task-${Date.now()}`, title, status: "todo", priority: "normal", scheduledDate: task.scheduledDate, isAllDay: true, deferredCount: 0, parentTaskId: task.id, projectId: task.projectId });
      setSubtaskTitle("");
    } catch (error) {
      showErrorToast(error);
    }
  };

  return (
    <li className={done ? "task-row task-row--done" : skipped ? "task-row task-row--skipped" : "task-row"}>
      <div className="task-row__main">
        <button aria-label={done ? "완료 취소" : skipped ? "다시 할 일로" : "완료"} aria-pressed={done} className={skipped ? "task-check task-check--skipped" : "task-check"} onClick={() => void onToggle(task)} type="button">{done ? <Check aria-hidden size={14} /> : skipped ? <Minus aria-hidden size={14} /> : null}</button>
        <button className="task-row__title" onClick={() => setIsOpenDetail((value) => !value)} type="button">
          <span>{task.priority === "high" ? <Flag aria-label="중요" className="task-flag" size={12} /> : null}{task.title}</span>
          <small>
            {[skipped ? "안 함" : "", task.startTime, !hideDate && task.scheduledDate !== today ? task.scheduledDate.slice(5).replace("-", "/") : "", project?.name, task.recurrence ? `↻ ${RECURRENCE_LABELS[task.recurrence]}` : "", subtasks.length ? `${subtasks.filter((item) => item.status === "done").length}/${subtasks.length}` : "", task.deferredCount > 1 ? `${task.deferredCount}번 미룸` : ""].filter(Boolean).join(" · ")}
          </small>
        </button>
        {isOpen(task) && task.scheduledDate <= today ? <button aria-label="내일로 미루기" className="os-icon-btn" onClick={() => void onReschedule(task, addDays(today, 1))} title="내일로" type="button"><CalendarClock aria-hidden size={15} /></button> : null}
      </div>
      {isOpenDetail ? (
        <div className="task-row__detail">
          <div className="os-seg" role="radiogroup" aria-label="상태">
            {([["todo", "남은 일"], ["done", "완료"], ["skipped", "안 함"]] as const).map(([key, label]) => {
              const active = key === "todo" ? isOpen(task) : task.status === key;
              return <button aria-checked={active} className={active ? "os-seg__item os-seg__item--active" : "os-seg__item"} key={key} onClick={() => { if (!active) void onSetStatus(task, key); }} role="radio" type="button">{label}</button>;
            })}
          </div>
          <div className="os-form-grid">
            <label className="os-field"><span>날짜</span><input onChange={(event) => event.target.value && void patch({ scheduledDate: event.target.value })} type="date" value={task.scheduledDate} /></label>
            <label className="os-field"><span>우선순위</span>
              <select onChange={(event) => void patch({ priority: event.target.value as TaskPriority })} value={task.priority}>
                <option value="high">높음</option><option value="normal">보통</option><option value="low">낮음</option>
              </select>
            </label>
            <label className="os-field"><span>프로젝트</span>
              <select onChange={(event) => void patch({ projectId: event.target.value || undefined })} value={task.projectId ?? ""}>
                <option value="">없음</option>
                {projects.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            <label className="os-field"><span>반복</span>
              <select onChange={(event) => void patch({ recurrence: (event.target.value || undefined) as TaskRecurrence | undefined })} value={task.recurrence ?? ""}>
                <option value="">반복 안 함</option>
                {Object.entries(RECURRENCE_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </label>
            <label className="os-field"><span>예상(분)</span><input inputMode="numeric" onChange={(event) => void patch({ estimateMinutes: event.target.value ? Number(event.target.value) : undefined })} type="number" value={task.estimateMinutes ?? ""} /></label>
          </div>
          {task.recurrence === "weekly" ? (
            <div className="os-chip-row" aria-label="반복 요일">
              {WEEKDAY_LABELS.map((label, day) => {
                const selected = task.recurrenceDays?.includes(day) ?? false;
                return <button aria-pressed={selected} className={selected ? "os-chip os-chip--active" : "os-chip"} key={label} onClick={() => void patch({ recurrenceDays: selected ? (task.recurrenceDays ?? []).filter((item) => item !== day) : [...(task.recurrenceDays ?? []), day] })} type="button">{label}</button>;
              })}
            </div>
          ) : null}
          <div className="task-subtasks">
            {subtasks.map((subtask) => (
              <div className={subtask.status === "done" ? "task-subtask task-subtask--done" : "task-subtask"} key={subtask.id}>
                <button aria-label="하위 할 일 완료" aria-pressed={subtask.status === "done"} className="task-check task-check--sm" onClick={() => void onToggle(subtask)} type="button">{subtask.status === "done" ? <Check aria-hidden size={11} /> : null}</button>
                <span>{subtask.title}</span>
              </div>
            ))}
            <div className="workout-add-exercise">
              <input aria-label="하위 할 일" onChange={(event) => setSubtaskTitle(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.nativeEvent.isComposing) { event.preventDefault(); void addSubtask(); } }} placeholder="하위 할 일 추가" value={subtaskTitle} />
              <button className="os-btn" disabled={!subtaskTitle.trim()} onClick={() => void addSubtask()} type="button">추가</button>
            </div>
          </div>
          <div className="os-action-row">
            <Link className="os-btn os-btn--ghost" href={`/m/record?edit=task&id=${encodeURIComponent(task.id)}&return=${encodeURIComponent("/m/plan")}`}>장소·사람·지출까지 편집</Link>
            <button aria-label="할 일 삭제" className="os-icon-btn os-icon-btn--danger" onClick={() => { if (confirmAction(`"${task.title}" 할 일을 삭제할까요?`)) void mutations.deleteTask(task.id); }} type="button"><Trash2 aria-hidden size={15} /></button>
          </div>
        </div>
      ) : null}
    </li>
  );
}

function TodayCard({ isLoading, taskRowProps, tasks }: { isLoading: boolean; taskRowProps: TaskRowProps; tasks: TaskItem[] }) {
  const [showDone, setShowDone] = useState(false);
  const open = tasks.filter(isOpen);
  const done = tasks.filter((task) => !isOpen(task));
  const doneCount = done.filter((task) => task.status === "done").length;
  const skippedCount = done.length - doneCount;
  const timed = open.filter((task) => task.startTime).sort((a, b) => (a.startTime ?? "").localeCompare(b.startTime ?? ""));
  const anytime = open.filter((task) => !task.startTime);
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

function OverdueCard({ onReschedule, onSetStatus, overdue, taskRowProps, today }: { onReschedule: (task: TaskItem, date: string) => Promise<void>; onSetStatus: (task: TaskItem, status: TaskStatus) => Promise<void>; overdue: TaskItem[]; taskRowProps: TaskRowProps; today: string }) {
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
function AllTasks({ rootTasks, taskRowProps, today }: { rootTasks: TaskItem[]; taskRowProps: TaskRowProps; today: string }) {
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

function Upcoming({ rootTasks, taskRowProps, today }: { rootTasks: TaskItem[]; taskRowProps: TaskRowProps; today: string }) {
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

function ProjectBoard({ projects, rootTasks, setProjects, taskRowProps }: { projects: ProjectRecord[]; rootTasks: TaskItem[]; setProjects: (updater: (current: ProjectRecord[]) => ProjectRecord[]) => void; taskRowProps: TaskRowProps }) {
  const [name, setName] = useState("");
  const [area, setArea] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);

  const create = async () => {
    if (!name.trim()) return;
    try {
      const saved = await projectTable.create({ id: "new", name, area: area || undefined, status: "active", sortOrder: projects.length });
      if (saved) setProjects((current) => [...current, saved]);
      setName("");
      setArea("");
      setIsFormOpen(false);
    } catch (error) {
      showErrorToast(error, "프로젝트를 만들지 못했어요. DB 갱신(supabase/patch.sql)이 적용됐는지 확인해 주세요.");
    }
  };

  const update = async (project: ProjectRecord) => {
    try {
      const saved = await projectTable.update(project);
      if (saved) setProjects((current) => current.map((item) => (item.id === saved.id ? saved : item)));
    } catch (error) {
      showErrorToast(error);
    }
  };

  const areas = [...new Set(projects.map((project) => project.area).filter((value): value is string => Boolean(value)))];

  const showForm = isFormOpen || projects.length === 0;

  return (
    <div className="os-stack">
      {showForm ? <section className="os-card">
        <div className="os-form-grid">
          <label className="os-field"><span>새 프로젝트</span><input onChange={(event) => setName(event.target.value)} placeholder="예: 이직 준비, 마라톤 완주" value={name} /></label>
          <label className="os-field"><span>영역</span><input list="project-areas" onChange={(event) => setArea(event.target.value)} placeholder="커리어, 건강, 관계..." value={area} /></label>
        </div>
        <datalist id="project-areas">{areas.map((item) => <option key={item} value={item} />)}</datalist>
        <button className="os-btn os-btn--primary" disabled={!name.trim()} onClick={() => void create()} type="button"><Plus aria-hidden size={14} /> 프로젝트 만들기</button>
      </section> : <button className="os-add-row" onClick={() => setIsFormOpen(true)} type="button"><Plus aria-hidden size={14} /> 새 프로젝트</button>}
      {projects.map((project) => {
        const tasks = rootTasks.filter((task) => task.projectId === project.id);
        const done = tasks.filter((task) => task.status === "done").length;
        const ratio = tasks.length ? done / tasks.length : 0;
        const isOpenProject = openId === project.id;
        return (
          <section className={project.status === "active" ? "os-card" : "os-card os-card--muted"} key={project.id}>
            <button className="os-card__head os-card__head--button" onClick={() => setOpenId(isOpenProject ? null : project.id)} type="button">
              <span><strong>{project.name}</strong>{project.area ? <small className="os-muted"> · {project.area}</small> : null}</span>
              <span className="os-muted">{done}/{tasks.length}</span>
            </button>
            <div className="os-progress" aria-label={`진행률 ${Math.round(ratio * 100)}%`}><span style={{ width: `${ratio * 100}%` }} /></div>
            {isOpenProject ? (
              <>
                <div className="os-form-grid">
                  <label className="os-field"><span>상태</span>
                    <select onChange={(event) => void update({ ...project, status: event.target.value as ProjectRecord["status"] })} value={project.status}>
                      <option value="active">진행 중</option><option value="paused">보류</option><option value="done">완료</option><option value="archived">보관</option>
                    </select>
                  </label>
                  <label className="os-field"><span>목표일</span><input onChange={(event) => void update({ ...project, targetDate: event.target.value || undefined })} type="date" value={project.targetDate ?? ""} /></label>
                </div>
                <TaskQuickAdd mutations={taskRowProps.mutations} projectId={project.id} today={taskRowProps.today} />
                <TaskList tasks={[...tasks].sort(compareTasks)} {...taskRowProps} />
                <button className="os-btn os-btn--ghost os-btn--danger" onClick={() => { if (confirmAction(`"${project.name}" 프로젝트를 삭제할까요? 할 일은 남고 프로젝트 연결만 풀립니다.`)) void projectTable.remove(project.id).then(() => setProjects((current) => current.filter((item) => item.id !== project.id))); }} type="button">프로젝트 삭제</button>
              </>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}

async function toggleHabit(habit: HabitRecord, date: string, logs: HabitLogRecord[], setLogs: (updater: (current: HabitLogRecord[]) => HabitLogRecord[]) => void) {
  const existing = logs.find((log) => log.habitId === habit.id && log.date === date);
  if (isAutoHabitLog(existing)) {
    showToast({ message: `${existing?.memo}으로 자동 달성된 날이에요. 해제하려면 그 기록을 수정하세요.`, tone: "info" });
    return;
  }
  try {
    if (existing) {
      setLogs((current) => current.filter((log) => log.id !== existing.id));
      await habitLogTable.remove(existing.id);
    } else {
      const saved = await habitLogTable.create({ id: "new", habitId: habit.id, date, value: 1 });
      if (saved) setLogs((current) => [saved, ...current]);
    }
  } catch (error) {
    showErrorToast(error);
  }
}

function HabitBoard({ habitLogs, habits, setHabitLogs, setHabits, today }: { habitLogs: HabitLogRecord[]; habits: HabitRecord[]; setHabitLogs: (updater: (current: HabitLogRecord[]) => HabitLogRecord[]) => void; setHabits: (updater: (current: HabitRecord[]) => HabitRecord[]) => void; today: string }) {
  const [name, setName] = useState("");
  const [icon, setIcon] = useState("");
  const [days, setDays] = useState<number[]>([]);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isManaging, setIsManaging] = useState(false);
  const week = Array.from({ length: 7 }, (_, index) => addDays(today, index - 6));

  const create = async () => {
    if (!name.trim()) return;
    try {
      const saved = await habitTable.create({ id: "new", name, icon: icon || undefined, scheduleDays: days.length ? days : undefined, targetPerWeek: days.length || 7, isArchived: false, sortOrder: habits.length });
      if (saved) setHabits((current) => [...current, saved]);
      setName("");
      setIcon("");
      setDays([]);
      setIsFormOpen(false);
    } catch (error) {
      showErrorToast(error, "습관을 만들지 못했어요. DB 갱신(supabase/patch.sql)이 적용됐는지 확인해 주세요.");
    }
  };

  const active = habits.filter((habit) => !habit.isArchived);
  const showForm = isFormOpen || active.length === 0;

  return (
    <div className="os-stack">
      {showForm ? <section className="os-card">
        <div className="os-form-grid">
          <label className="os-field"><span>새 습관</span><input onChange={(event) => setName(event.target.value)} placeholder="예: 물 2L, 영어 20분, 명상" value={name} /></label>
          <label className="os-field"><span>아이콘</span><input maxLength={2} onChange={(event) => setIcon(event.target.value)} placeholder="💧" value={icon} /></label>
        </div>
        <div className="os-chip-row" aria-label="요일 (비우면 매일)">
          {WEEKDAY_LABELS.map((label, day) => <button aria-pressed={days.includes(day)} className={days.includes(day) ? "os-chip os-chip--active" : "os-chip"} key={label} onClick={() => setDays((current) => current.includes(day) ? current.filter((item) => item !== day) : [...current, day])} type="button">{label}</button>)}
          <span className="os-muted">{days.length ? `주 ${days.length}회` : "매일"}</span>
        </div>
        <button className="os-btn os-btn--primary" disabled={!name.trim()} onClick={() => void create()} type="button"><Repeat aria-hidden size={14} /> 습관 만들기</button>
        {active.length === 0 ? <p className="os-hint">‘운동’, ‘독서’, ‘일기’처럼 기록과 겹치는 습관은 기록만 남겨도 자동으로 체크돼요.</p> : null}
      </section> : null}

      {active.length > 0 ? (
        <section className="os-card">
          <div className="os-card__head">
            <strong>최근 7일</strong>
            <span className="os-head-actions">
              <button className="os-text-btn" onClick={() => setIsManaging((value) => !value)} type="button">{isManaging ? "완료" : "관리"}</button>
              {!showForm ? <button className="os-text-btn" onClick={() => setIsFormOpen(true)} type="button">+ 새 습관</button> : null}
            </span>
          </div>
          <div className="habit-grid" role="table" aria-label="최근 7일 습관">
            <div className="habit-grid__row habit-grid__row--head" role="row">
              <span />
              {week.map((date) => <span key={date}>{WEEKDAY_LABELS[new Date(`${date}T00:00:00`).getDay()]}<small>{date.slice(8)}</small></span>)}
              <span>연속</span>
            </div>
            {active.map((habit) => (
              <div className="habit-grid__row" key={habit.id} role="row">
                <span className="habit-grid__name" title={`최근 4주 달성률 ${Math.round(habitRate(habit, habitLogs, today) * 100)}%`}>{habit.icon ? `${habit.icon} ` : ""}{habit.name}</span>
                {week.map((date) => {
                  const log = habitLogs.find((item) => item.habitId === habit.id && item.date === date);
                  const done = Boolean(log);
                  const scheduled = isHabitScheduled(habit, date);
                  return <button aria-label={`${habit.name} ${date}${isAutoHabitLog(log) ? " 자동 달성" : ""}`} aria-pressed={done} title={isAutoHabitLog(log) ? `${log?.memo}으로 자동 달성` : undefined} className={`habit-cell${done ? " habit-cell--done" : ""}${isAutoHabitLog(log) ? " habit-cell--auto" : ""}${scheduled ? "" : " habit-cell--off"}`} key={date} onClick={() => void toggleHabit(habit, date, habitLogs, setHabitLogs)} type="button">{done ? <Check aria-hidden size={12} /> : null}</button>;
                })}
                <span className="habit-grid__streak">{habitStreak(habit, habitLogs, today)}</span>
              </div>
            ))}
          </div>
          {isManaging ? <ul className="os-list os-list--tight">
            {active.map((habit) => (
              <li className="habit-meta" key={habit.id}>
                <span>{habit.name}</span>
                <span className="os-muted">4주 달성률 {Math.round(habitRate(habit, habitLogs, today) * 100)}%</span>
                <button className="os-btn os-btn--ghost" onClick={() => void habitTable.update({ ...habit, isArchived: true }).then((saved) => saved && setHabits((current) => current.map((item) => (item.id === saved.id ? saved : item))))} type="button">보관</button>
              </li>
            ))}
          </ul> : null}
        </section>
      ) : null}
    </div>
  );
}
