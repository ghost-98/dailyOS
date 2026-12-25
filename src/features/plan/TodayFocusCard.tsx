"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Plus, Target, X } from "lucide-react";
import { showErrorToast } from "@/components/ui/Toast";
import { addDays } from "@/features/calendar/dateUtils";
import { dailyFocusTable, type DailyFocusRecord } from "@/features/data/planning/focus";
import { FOCUS_LIMIT, focusCandidates, resolveFocus, suggestFocus } from "@/features/plan/focusLogic";
import { compareTasks, isOpen } from "@/features/plan/planLogic";
import type { TaskItem } from "@/types/domain";

type Props = {
  tasks: TaskItem[];
  today: string;
  onToggle: (task: TaskItem) => Promise<void>;
  /** 집중으로 고른 남은 일 id. 아래 오늘 목록에서 겹쳐 보이지 않게 뺀다. */
  onFocusChange?: (ids: string[]) => void;
};

/**
 * 오늘의 집중: 할 일 중 오늘 꼭 끝낼 세 가지. 목록이 길어도 무엇부터 할지 한눈에 보이게 한다.
 * 고르지 않았으면 중요·마감·미룬 횟수로 추천하고, 어제 못 끝낸 집중은 먼저 올린다.
 */
export function TodayFocusCard({ onFocusChange, onToggle, tasks, today }: Props) {
  const [records, setRecords] = useState<DailyFocusRecord[]>(() => dailyFocusTable.peek() ?? []);
  const [isPicking, setIsPicking] = useState(false);
  const [isUnavailable, setIsUnavailable] = useState(false);

  useEffect(() => {
    void dailyFocusTable.list().then(setRecords).catch((error) => console.error("Failed to load daily focus", error));
  }, []);

  const todayRecord = records.find((record) => record.date === today);
  const yesterdayIds = useMemo(() => records.find((record) => record.date === addDays(today, -1))?.taskIds ?? [], [records, today]);
  const chosen = useMemo(() => resolveFocus(todayRecord?.taskIds ?? [], tasks), [tasks, todayRecord]);
  const suggested = useMemo(() => (todayRecord ? [] : suggestFocus(tasks, today, yesterdayIds)), [tasks, today, todayRecord, yesterdayIds]);
  const pickable = useMemo(() => focusCandidates(tasks, today).filter((task) => !chosen.some((item) => item.id === task.id)).sort(compareTasks), [chosen, tasks, today]);
  const doneCount = chosen.filter((task) => task.status === "done").length;

  useEffect(() => {
    onFocusChange?.(chosen.filter(isOpen).map((task) => task.id));
  }, [chosen, onFocusChange]);

  const save = async (taskIds: string[]) => {
    const record = { id: todayRecord?.id ?? "new", date: today, taskIds: taskIds.slice(0, FOCUS_LIMIT) };
    // 화면은 먼저 바꾸고, 저장이 실패하면 되돌린다.
    const previous = records;
    setRecords((current) => [record, ...current.filter((item) => item.date !== today)]);
    try {
      const saved = await dailyFocusTable.upsert(record, "user_id,focus_date");
      if (saved) setRecords((current) => [saved, ...current.filter((item) => item.date !== today)]);
    } catch (error) {
      setRecords(previous);
      setIsUnavailable(true);
      showErrorToast(error, "오늘의 집중을 저장하지 못했어요. DB 갱신(supabase/patch.sql)이 필요할 수 있어요.");
    }
  };

  const add = (task: TaskItem) => {
    const next = [...chosen.map((item) => item.id), task.id];
    if (next.length >= FOCUS_LIMIT) setIsPicking(false);
    void save(next);
  };
  const remove = (task: TaskItem) => void save(chosen.filter((item) => item.id !== task.id).map((item) => item.id));

  // 오늘 할 일이 하나도 없고 고른 것도 없으면 카드를 띄우지 않는다.
  if (!todayRecord && suggested.length === 0) return null;
  if (isUnavailable && !todayRecord) return null;

  return (
    <section className="os-card focus-card" aria-label="오늘의 집중">
      <div className="os-card__head">
        <strong><Target aria-hidden size={15} /> 오늘의 집중</strong>
        {chosen.length ? <span className="os-muted">{doneCount}/{chosen.length} 끝냄</span> : null}
      </div>

      {todayRecord ? (
        <>
          {chosen.length ? (
            <ol className="focus-list">
              {chosen.map((task, index) => {
                const done = task.status === "done";
                return (
                  <li className={done ? "focus-item focus-item--done" : "focus-item"} key={task.id}>
                    <span className="focus-item__num">{index + 1}</span>
                    <button aria-label={done ? "완료 취소" : "완료"} aria-pressed={done} className="task-check" onClick={() => void onToggle(task)} type="button">{done ? <Check aria-hidden size={14} /> : null}</button>
                    <span className="focus-item__title">{task.title}</span>
                    <button aria-label={`${task.title} 집중에서 빼기`} className="os-icon-btn" onClick={() => remove(task)} type="button"><X aria-hidden size={14} /></button>
                  </li>
                );
              })}
            </ol>
          ) : <p className="os-muted">오늘 꼭 끝낼 일을 세 개까지 골라 보세요.</p>}
          {doneCount === chosen.length && chosen.length > 0 ? <p className="focus-card__cheer">오늘의 집중을 모두 끝냈어요.</p> : null}
          {chosen.length < FOCUS_LIMIT && pickable.length > 0 ? (
            <button className="os-text-btn" onClick={() => setIsPicking((value) => !value)} type="button"><Plus aria-hidden size={14} /> {isPicking ? "닫기" : "할 일에서 고르기"}</button>
          ) : null}
        </>
      ) : (
        <>
          <p className="os-muted">무엇부터 할지 정해 두면 하루가 덜 흩어져요. 이렇게 해 볼까요?</p>
          <ol className="focus-list focus-list--suggest">
            {suggested.map((task, index) => (
              <li className="focus-item" key={task.id}>
                <span className="focus-item__num">{index + 1}</span>
                <span className="focus-item__title">{task.title}</span>
                {yesterdayIds.includes(task.id) ? <small className="os-chip">어제부터</small> : task.priority === "high" ? <small className="os-chip">중요</small> : (task.dueDate ?? task.scheduledDate) < today ? <small className="os-chip">밀린 일</small> : null}
              </li>
            ))}
          </ol>
          <div className="focus-card__actions">
            <button className="os-btn os-btn--primary" onClick={() => void save(suggested.map((task) => task.id))} type="button">이대로 정하기</button>
            <button className="os-btn os-btn--ghost" onClick={() => { void save([]); setIsPicking(true); }} type="button">직접 고르기</button>
          </div>
        </>
      )}

      {isPicking && todayRecord && chosen.length < FOCUS_LIMIT ? (
        <ul className="focus-picker" aria-label="집중할 일 고르기">
          {pickable.slice(0, 12).map((task) => (
            <li key={task.id}>
              <button className="os-row" onClick={() => add(task)} type="button">
                <span className="os-row__main"><strong>{task.title}</strong>{(task.dueDate ?? task.scheduledDate) < today ? <small>밀린 일</small> : null}</span>
                <Plus aria-hidden size={14} />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
