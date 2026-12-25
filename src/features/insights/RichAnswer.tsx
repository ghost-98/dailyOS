import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { formatShortDate } from "@/features/calendar/dateUtils";

const INLINE = /(\*\*[^*\n]+\*\*|\[\[\d{4}-\d{2}-\d{2}\]\])/g;

/** 날짜 근거 [[YYYY-MM-DD]]는 그날 하루 화면으로 가는 칩, **굵게**는 강조로 바꾼다. */
function renderInline(text: string) {
  return text.split(INLINE).map((part, index) => {
    if (/^\[\[\d{4}-\d{2}-\d{2}\]\]$/.test(part)) {
      const date = part.slice(2, -2);
      return <Link className="rich-date" href={`/m/day?date=${date}`} key={index} title="그날 기록 보기">{formatShortDate(date)}</Link>;
    }
    if (/^\*\*[^*]+\*\*$/.test(part)) return <strong key={index}>{part.slice(2, -2)}</strong>;
    return <Fragment key={index}>{part}</Fragment>;
  });
}

/** AI 답변 표시: 제목(##), 목록(- ), 날짜 근거 링크. 그 밖의 마크다운은 글자 그대로 둔다. */
export function RichAnswer({ text, className = "" }: { text: string; className?: string }) {
  const blocks: ReactNode[] = [];
  let list: ReactNode[] = [];
  const flush = () => {
    if (list.length) blocks.push(<ul className="rich-list" key={`list-${blocks.length}`}>{list}</ul>);
    list = [];
  };
  text.split("\n").forEach((rawLine, index) => {
    const line = rawLine.trimEnd();
    const bullet = line.match(/^\s*(?:[-*•]|\d+\.)\s+(.*)$/);
    if (bullet) {
      list.push(<li key={index}>{renderInline(bullet[1])}</li>);
      return;
    }
    flush();
    if (!line.trim()) return;
    const heading = line.match(/^#{1,4}\s+(.*)$/);
    if (heading) blocks.push(<strong className="rich-heading" key={index}>{renderInline(heading[1])}</strong>);
    else blocks.push(<p key={index}>{renderInline(line)}</p>);
  });
  flush();
  return <div className={`rich-answer ${className}`.trim()}>{blocks}</div>;
}
