"use client";

import { useState } from "react";
import { FormField } from "@/components/ui/FormField";
import { showErrorToast } from "@/components/ui/Toast";
import { MobileSheetSubmitButton } from "@/components/ui/MobileSheetSubmitButton";
import { formatFullDate } from "@/features/calendar/dateUtils";
import type { LifeMediaUploadInput, LifePhotoRecord } from "@/types/domain";
import { RecordLinkTargetField } from "@/features/screens/record/components/RecordLinkTargetField";
import type { RecordLinkTargetOption } from "@/features/screens/record/components/RecordLinkTargetField";
import type { RecordLinkedTarget } from "@/features/records/targets/linkedTarget";
import { RecordCreateSheet } from "@/features/screens/record/components/RecordCreateSheet";
import { createLifeMediaUploadInput } from "@/features/records/media/photoMetadata";

export function PhotoCreateForm({
  defaultDate,
  initialPhoto,
  message,
  onBack,
  onDone,
  onMessage,
  onSavePhotos,
  onUpdatePhoto,
  linkTargets,
}: {
  defaultDate: string;
  initialPhoto?: LifePhotoRecord;
  message: string;
  onBack: () => void;
  onDone: () => void;
  onMessage: (value: string) => void;
  onSavePhotos: (date: string, uploads: LifeMediaUploadInput[], caption?: string, linkedTarget?: RecordLinkedTarget) => Promise<void> | void;
  onUpdatePhoto: (id: string, date: string, caption?: string, linkedTarget?: RecordLinkedTarget) => Promise<void> | void;
  linkTargets: RecordLinkTargetOption[];
}) {
  const [date, setDate] = useState(initialPhoto?.date ?? defaultDate);
  const [caption, setCaption] = useState(initialPhoto?.caption ?? "");
  const [files, setFiles] = useState<File[]>([]);
  const [linkedTarget, setLinkedTarget] = useState<RecordLinkedTarget | undefined>(() => initialPhoto?.linkedTargetId && initialPhoto.linkedTargetType ? { id: initialPhoto.linkedTargetId, title: initialPhoto.linkedTargetTitle ?? "연결 대상", type: initialPhoto.linkedTargetType } : undefined);
  const [isSaving, setIsSaving] = useState(false);

  const save = async () => {
    if ((!initialPhoto && files.length === 0) || isSaving) return;

    setIsSaving(true);
    try {
      if (initialPhoto) await onUpdatePhoto(initialPhoto.id, date, caption.trim() || undefined, linkedTarget);
      else await onSavePhotos(date, await Promise.all(files.map(createLifeMediaUploadInput)), caption.trim() || undefined, linkedTarget);
      onMessage(initialPhoto ? "사진을 수정했어요." : "사진을 추가했어요.");
      onDone();
    } catch (error) {
      showErrorToast(error);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <RecordCreateSheet dateLabel={formatFullDate(date)} onClose={onBack} submit={<MobileSheetSubmitButton disabled={(!initialPhoto && files.length === 0) || isSaving} onClick={save}>{isSaving ? "저장 중..." : initialPhoto ? "수정 저장" : "사진 추가"}</MobileSheetSubmitButton>} title={initialPhoto ? "사진 수정" : "사진 추가"}>
      <div className="record-create-flow__form">
        <FormField label="날짜">
          <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
        </FormField>
        <FormField label="연결 대상">
          <RecordLinkTargetField date={date} onChange={setLinkedTarget} options={linkTargets} value={linkedTarget} />
        </FormField>
        {!initialPhoto ? <FormField label="사진/영상">
          <input
            accept="image/*,video/*"
            multiple
            type="file"
            onChange={(event) => setFiles(Array.from(event.target.files ?? []))}
          />
        </FormField> : null}
        <FormField label="설명">
          <input placeholder="예: 산책 기록, 모임 사진" value={caption} onChange={(event) => setCaption(event.target.value)} />
        </FormField>
        {files.length > 0 ? <p className="life-health-message">{files.length}개 파일을 선택했어요.</p> : null}
        {message ? <p className="life-health-message">{message}</p> : null}
      </div>
    </RecordCreateSheet>
  );
}
