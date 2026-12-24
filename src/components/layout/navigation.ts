import { CalendarDays, Dumbbell, ListChecks, Plus, Sparkles } from "lucide-react";
import type { LucideIcon } from "lucide-react";

type NavItem = {
  href: string;
  icon: LucideIcon;
  key: string;
  label: string;
};

/** 하단 탭: 매일 쓰는 다섯 축. 검색·보관함·설정은 상단 유틸리티로 옮겼다. */
export const mobileNav: NavItem[] = [
  { label: "하루", href: "/m/day", key: "day", icon: CalendarDays },
  { label: "계획", href: "/m/plan", key: "plan", icon: ListChecks },
  { label: "+", href: "/m/record", key: "record", icon: Plus },
  { label: "운동", href: "/m/workout", key: "workout", icon: Dumbbell },
  { label: "인사이트", href: "/m/insights", key: "insights", icon: Sparkles },
];

/** 화면 제목과 활성 상태 계산에 쓰는 전체 페이지 목록 */
export const appPages = [
  { key: "day", href: "/m/day", label: "하루" },
  { key: "plan", href: "/m/plan", label: "계획" },
  { key: "workout", href: "/m/workout", label: "운동" },
  { key: "insights", href: "/m/insights", label: "인사이트" },
  { key: "search", href: "/m/search", label: "기록 찾기" },
  { key: "other", href: "/m/other", label: "보관함" },
  { key: "settings", href: "/m/settings", label: "설정" },
  { key: "record", href: "/m/record", label: "새 기록" },
] as const;

export function findActivePage(pathname: string) {
  return appPages.find((item) => pathname === item.href || pathname.startsWith(`${item.href}/`));
}
