"use client";

import { useState } from "react";
import { ListChecks, Plus } from "lucide-react";
import { showErrorToast, showToast } from "@/components/ui/Toast";
import { parseQuickCapture } from "@/features/capture/parseQuickCapture";
import { type Mutations } from "@/features/plan/components/TaskRow";

export function TaskQuickAdd({ mutations, projectId, today }: { mutations: Mutations; projectId?: string; today: string }) {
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
