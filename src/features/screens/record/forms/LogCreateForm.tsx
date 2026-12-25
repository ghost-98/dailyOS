"use client";

import { useState } from "react";
import { FormField } from "@/components/ui/FormField";
import { showErrorToast } from "@/components/ui/Toast";
import { MobileSheetSubmitButton } from "@/components/ui/MobileSheetSubmitButton";
import { formatFullDate } from "@/features/calendar/dateUtils";
import type { DailyLogRecord } from "@/types/domain";
import { RecordLinkTargetField } from "@/features/screens/record/components/RecordLinkTargetField";
import type { RecordLinkTargetOption } from "@/features/screens/record/components/RecordLinkTargetField";
import type { RecordLinkedTarget } from "@/features/records/targets/linkedTarget";
import { RecordCreateSheet } from "@/features/screens/record/components/RecordCreateSheet";

export function LogCreateForm({
  defaultDate,
  initialLog,
  message,
  onBack,
  onDone,
  onMessage,
  onSave,
  linkTargets,
}: {
  defaultDate: string;
  initialLog?: DailyLogRecord;
  message: string;
  onBack: () => void;
  onDone: () => void;
  onMessage: (value: string) => void;
  onSave: (date: string, content: string, linkedTarget?: RecordLinkedTarget) => Promise<void> | void;
  linkTargets: RecordLinkTargetOption[];
}) {
  const [date, setDate] = useState(initialLog?.date ?? defaultDate);
  const [content, setContent] = useState(initialLog?.content ?? "");
  const [linkedTarget, setLinkedTarget] = useState<RecordLinkedTarget | undefined>(() => initialLog?.linkedTargetId && initialLog.linkedTargetType ? { id: initialLog.linkedTargetId, title: initialLog.linkedTargetTitle ?? "연결 대상", type: initialLog.linkedTargetType } : undefined);
  const [isSaving, setIsSaving] = useState(false);

  const save = async () => {
    if (!content.trim()) return;
    setIsSaving(true);
    try {
      await onSave(date, content.trim(), linkedTarget);
      onMessage(initialLog ? "기록을 수정했어요." : "기록을 추가했어요.");
      onDone();
    } catch (error) {
      showErrorToast(error);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <RecordCreateSheet dateLabel={formatFullDate(date)} onClose={onBack} submit={<MobileSheetSubmitButton disabled={!content.trim() || isSaving} onClick={save}>{isSaving ? "저장 중..." : initialLog ? "수정 저장" : "기록 추가"}</MobileSheetSubmitButton>} title={initialLog ? "기록 수정" : "기록 추가"}>
      <div className="record-create-flow__form">
        <FormField label="날짜">
          <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
        </FormField>
        <FormField label="연결 대상">
          <RecordLinkTargetField date={date} onChange={setLinkedTarget} options={linkTargets} value={linkedTarget} />
        </FormField>
        <FormField label="내용">
          <textarea placeholder="오늘 기억하고 싶은 문장" value={content} onChange={(event) => setContent(event.target.value)} />
        </FormField>
        {message ? <p className="life-health-message">{message}</p> : null}
      </div>
    </RecordCreateSheet>
  );
}
