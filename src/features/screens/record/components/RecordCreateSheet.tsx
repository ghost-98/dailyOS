import type { ReactNode } from "react";
import { ChevronLeft } from "lucide-react";

/**
 * 기록 입력 화면의 공통 틀(os-* 디자인).
 * 머리: 뒤로 · 제목 · 날짜 / 본문: 카드 / 아래: 저장 버튼(화면 아래에 붙어 있음).
 * `sectioned`이면 본문을 카드 하나로 감싸지 않고, 안에서 FormSection으로 여러 카드를 나눈다.
 */
export function RecordCreateSheet({ children, dateLabel, onClose, sectioned = false, submit, title }: { children: ReactNode; dateLabel: string; onClose: () => void; sectioned?: boolean; submit: ReactNode; title: string }) {
  return (
    <div className="os-page record-form">
      <header className="record-form__head">
        <button aria-label="뒤로" className="os-icon-btn" onClick={onClose} title="뒤로" type="button"><ChevronLeft aria-hidden size={20} /></button>
        <div className="record-form__title">
          <h1>{title}</h1>
          <small>{dateLabel}</small>
        </div>
      </header>
      {sectioned ? <div className="record-form__sections">{children}</div> : <div className="os-card record-form__card">{children}</div>}
      <div className="record-form__submit">{submit}</div>
    </div>
  );
}

/** 입력 항목 묶음 카드. 제목은 짧게(무엇을·언제·어디서·더 남기기). */
export function FormSection({ children, title }: { children: ReactNode; title?: string }) {
  return (
    <section className="os-card record-form__card" aria-label={title}>
      {title ? <h2 className="record-form__section-title">{title}</h2> : null}
      {children}
    </section>
  );
}

/** 시간 방식: 하루 중(시간 없음) · 시작만 · 시작–끝. 활동·할 일·일정이 같이 쓴다. */
export function TimeModeSeg({ hasEndTime, hasTime, onChange }: { hasEndTime: boolean; hasTime: boolean; onChange: (next: { hasTime: boolean; hasEndTime: boolean }) => void }) {
  const options = [["none", "하루 중"], ["start", "시작만"], ["range", "시작–끝"]] as const;
  return (
    <div className="os-seg os-seg--wide" role="radiogroup" aria-label="시간 설정">
      {options.map(([key, text]) => {
        const active = key === "none" ? !hasTime : key === "start" ? hasTime && !hasEndTime : hasTime && hasEndTime;
        return (
          <button aria-checked={active} className={active ? "os-seg__item os-seg__item--active" : "os-seg__item"} key={key} onClick={() => onChange({ hasTime: key !== "none", hasEndTime: key === "range" })} role="radio" type="button">{text}</button>
        );
      })}
    </div>
  );
}

/** 금액 입력: 천 단위 쉼표 표시, 저장 값은 숫자 문자열 그대로. */
export function MoneyInput({ onChange, value }: { onChange: (digits: string) => void; value: string }) {
  return (
    <span className="record-form__money">
      <input inputMode="numeric" placeholder="0" value={value ? Number(value).toLocaleString("ko-KR") : ""} onChange={(event) => onChange(event.target.value.replace(/[^\d]/g, ""))} />
      <small>원</small>
    </span>
  );
}
