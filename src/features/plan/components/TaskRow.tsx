"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarClock, Check, Flag, Minus, Trash2 } from "lucide-react";
import { showErrorToast } from "@/components/ui/Toast";
import { confirmAction } from "@/lib/actionGuards";
import { addDays } from "@/features/calendar/dateUtils";
import { useRecordsDataState } from "@/features/records/state/useRecordsDataState";
import { RECURRENCE_LABELS, WEEKDAY_LABELS, isOpen } from "@/features/plan/planLogic";
import type { ProjectRecord, TaskItem, TaskPriority, TaskRecurrence, TaskStatus } from "@/types/domain";

export type Mutations = ReturnType<typeof useRecordsDataState>["mutations"];

export type TaskRowProps = {
  mutations: Mutations;
  onConvertToHabit?: (task: TaskItem) => Promise<void>;
  onReschedule: (task: TaskItem, date: string) => Promise<void>;
  onSetStatus: (task: TaskItem, status: TaskStatus) => Promise<void>;
  onToggle: (task: TaskItem) => Promise<void>;
  projects: ProjectRecord[];
  subtasksByParent: Map<string, TaskItem[]>;
  today: string;
  /** 날짜별로 묶인 목록에서는 줄마다 날짜를 다시 쓰지 않는다. */
  hideDate?: boolean;
};

export function TaskList({ tasks, ...props }: TaskRowProps & { tasks: TaskItem[] }) {
  if (tasks.length === 0) return null;
  return <ul className="os-list os-list--tight">{tasks.map((task) => <TaskRow key={task.id} task={task} {...props} />)}</ul>;
}

function TaskRow({ hideDate, mutations, onConvertToHabit, onReschedule, onSetStatus, onToggle, projects, subtasksByParent, task, today }: TaskRowProps & { task: TaskItem }) {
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
          {task.recurrence && task.recurrence !== "monthly" && !task.parentTaskId && onConvertToHabit ? (
            <div className="task-habit-hint">
              <span>꾸준히 쌓는 일이라면 <b>습관</b>이 더 잘 맞아요. 연속 기록과 달성률로 볼 수 있어요.</span>
              <button className="os-text-btn" onClick={() => void onConvertToHabit(task)} type="button">습관으로 옮기기</button>
            </div>
          ) : null}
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
