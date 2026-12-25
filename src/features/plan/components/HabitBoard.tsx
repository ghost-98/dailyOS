"use client";

import { useState } from "react";
import { Check, Repeat } from "lucide-react";
import { showErrorToast, showToast } from "@/components/ui/Toast";
import { addDays } from "@/features/calendar/dateUtils";
import { habitLogTable, habitTable } from "@/features/data/planning/api";
import { RECURRENCE_LABELS, WEEKDAY_LABELS, habitRate, habitStreak, isHabitScheduled } from "@/features/plan/planLogic";
import { isAutoHabitLog } from "@/features/links/recordLinks";
import type { HabitLogRecord, HabitRecord, TaskItem } from "@/types/domain";

export async function toggleHabit(habit: HabitRecord, date: string, logs: HabitLogRecord[], setLogs: (updater: (current: HabitLogRecord[]) => HabitLogRecord[]) => void) {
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

export function HabitBoard({ habitLogs, habits, setHabitLogs, setHabits, today }: { habitLogs: HabitLogRecord[]; habits: HabitRecord[]; setHabitLogs: (updater: (current: HabitLogRecord[]) => HabitLogRecord[]) => void; setHabits: (updater: (current: HabitRecord[]) => HabitRecord[]) => void; today: string }) {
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

export function HabitLikeTasksCard({ items, onConvert }: { items: Array<{ task: TaskItem; doneCount: number }>; onConvert: (task: TaskItem) => Promise<void> }) {
  return (
    <section className="os-card habit-like" aria-label="습관으로 옮길 만한 반복 할 일">
      <div className="os-card__head"><strong>습관에 더 가까운 반복 할 일</strong></div>
      <p className="os-muted">할 일은 끝내면 끝나는 일, 습관은 꾸준히 쌓는 일이에요. 옮기면 연속 기록과 달성률로 볼 수 있어요.</p>
      <ul className="os-list os-list--tight">
        {items.map(({ task, doneCount }) => (
          <li className="habit-like__row" key={task.id}>
            <span><b>{task.title}</b> <small className="os-muted">↻ {RECURRENCE_LABELS[task.recurrence!]}{doneCount ? ` · ${doneCount}번 함` : ""}</small></span>
            <button className="os-btn os-btn--ghost" onClick={() => void onConvert(task)} type="button">습관으로</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
