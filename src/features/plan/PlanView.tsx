"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Check } from "lucide-react";
import { showErrorToast, showToast } from "@/components/ui/Toast";
import { confirmAction } from "@/lib/actionGuards";
import { formatDateKey } from "@/features/calendar/dateUtils";
import { habitLogTable, habitTable, projectTable } from "@/features/data/planning/api";
import { useRecordsDataState } from "@/features/records/state/useRecordsDataState";
import { buildNextRecurringTask, compareTasks, findHabitLikeTasks, isHabitScheduled, isOpen, planHabitConversion } from "@/features/plan/planLogic";
import { TodayFocusCard } from "@/features/plan/TodayFocusCard";
import { dateRange, isAutoHabitLog, mergeHabitLogs } from "@/features/links/recordLinks";
import type { HabitLogRecord, HabitRecord, ProjectRecord, TaskItem, TaskStatus } from "@/types/domain";
import { HabitBoard, HabitLikeTasksCard, toggleHabit } from "@/features/plan/components/HabitBoard";
import { ProjectBoard } from "@/features/plan/components/ProjectBoard";
import { TaskQuickAdd } from "@/features/plan/components/TaskQuickAdd";
import { AllTasks, OverdueCard, TodayCard, Upcoming } from "@/features/plan/components/TaskSections";

type Tab = "today" | "upcoming" | "all" | "projects" | "habits";

export function PlanView() {
  const { data, isLoading, mutations } = useRecordsDataState();
  // 캐시에 있으면 첫 그림부터 채워서 탭 이동 때 빈 화면이 번쩍이지 않게 한다.
  const [projects, setProjects] = useState<ProjectRecord[]>(() => projectTable.peek() ?? []);
  const [habits, setHabits] = useState<HabitRecord[]>(() => habitTable.peek() ?? []);
  const [habitLogs, setHabitLogs] = useState<HabitLogRecord[]>(() => habitLogTable.peek() ?? []);
  const [tab, setTab] = useState<Tab>("today");
  const [projectFilter, setProjectFilter] = useState<string | null>(null);
  const [focusIds, setFocusIds] = useState<string[]>([]);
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

  const habitLike = useMemo(() => findHabitLikeTasks(rootTasks, habits), [habits, rootTasks]);

  /** 반복 할 일 → 습관. 완료한 회차는 습관 기록으로 옮기고, 남은 회차만 정리한다(완료 이력 행은 그대로 둔다). */
  const convertToHabit = async (task: TaskItem) => {
    const plan = planHabitConversion(task, data.tasks);
    const message = [
      `"${plan.habit.name}"을(를) 습관으로 옮길까요?`,
      plan.logDates.length ? `지금까지 한 ${plan.logDates.length}번은 습관 기록으로 이어져요.` : "",
      plan.openTaskIds.length ? `남아 있는 반복 할 일 ${plan.openTaskIds.length}개는 정리돼요. 끝낸 할 일 기록은 그대로 남아요.` : "",
    ].filter(Boolean).join("\n");
    if (!confirmAction(message)) return;
    try {
      const habit = await habitTable.create({ id: "new", name: plan.habit.name, scheduleDays: plan.habit.scheduleDays, targetPerWeek: plan.habit.targetPerWeek, isArchived: false, sortOrder: habits.length });
      if (!habit) return;
      const known = new Set(habitLogs.filter((log) => log.habitId === habit.id).map((log) => log.date));
      const createdLogs: HabitLogRecord[] = [];
      for (const date of plan.logDates) {
        if (known.has(date)) continue;
        const saved = await habitLogTable.create({ id: "new", habitId: habit.id, date, value: 1, memo: "할 일에서 옮김" });
        if (saved) createdLogs.push(saved);
      }
      for (const id of plan.openTaskIds) await mutations.deleteTask(id);
      setHabits((current) => [...current, habit]);
      setHabitLogs((current) => [...createdLogs, ...current]);
      setTab("habits");
      showToast(`"${habit.name}"을(를) 습관으로 옮겼어요.`);
    } catch (error) {
      showErrorToast(error, "습관으로 옮기지 못했어요.");
    }
  };

  const taskRowProps = { mutations, onConvertToHabit: convertToHabit, onReschedule: reschedule, onSetStatus: setStatus, onToggle: toggle, projects, subtasksByParent, today };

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
            <TodayFocusCard onFocusChange={setFocusIds} onToggle={toggle} tasks={data.tasks} today={today} />
            <TodayCard focusIds={focusIds} isLoading={isLoading} taskRowProps={taskRowProps} tasks={todayTasks} />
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

        {tab === "habits" ? <>
          {habitLike.length > 0 ? <HabitLikeTasksCard items={habitLike} onConvert={convertToHabit} /> : null}
          <HabitBoard habitLogs={effectiveLogs} habits={habits} setHabitLogs={setHabitLogs} setHabits={setHabits} today={today} />
        </> : null}
      </div>
    </div>
  );
}
