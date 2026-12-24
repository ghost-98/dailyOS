import Link from "next/link";
import { Archive, Search, Settings } from "lucide-react";

const utilities = [
  { key: "search", href: "/m/search", label: "기록 찾기", icon: Search },
  { key: "other", href: "/m/other", label: "보관함", icon: Archive },
  { key: "settings", href: "/m/settings", label: "설정", icon: Settings },
] as const;

/** 탭마다 "여기서 무엇을 하는지"를 한 줄로 알려 준다. */
const PAGE_HINTS: Record<string, string> = {
  day: "적고, 하루를 되돌아보기",
  plan: "할 일과 습관",
  workout: "운동 기록과 성장",
  insights: "패턴과 회고",
  search: "지난 기록 찾기",
  other: "사람·장소·사진·가계부",
  record: "자세히 기록하기",
};

/** 모바일 상단 유틸리티: 하단 탭에서 빠진 검색·보관함·설정을 한 번에 연다. */
export function MobileTopBar({ activePage, title }: { activePage?: string; title?: string }) {
  return (
    <header className="mobile-top-bar">
      <div className="mobile-top-bar__heading">
        <strong className="mobile-top-bar__title">{title ?? "dailyOS"}</strong>
        {activePage && PAGE_HINTS[activePage] ? <span className="mobile-top-bar__hint">{PAGE_HINTS[activePage]}</span> : null}
      </div>
      <nav className="mobile-top-bar__actions" aria-label="유틸리티">
        {utilities.map(({ key, href, label, icon: Icon }) => (
          <Link aria-current={activePage === key ? "page" : undefined} aria-label={label} className="mobile-top-bar__link" href={href} key={key} title={label}>
            <Icon aria-hidden size={18} />
          </Link>
        ))}
      </nav>
    </header>
  );
}
