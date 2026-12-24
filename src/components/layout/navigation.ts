import { Archive, CalendarDays, ListChecks, Plus, Sparkles } from "lucide-react";
import type { LucideIcon } from "lucide-react";

type NavItem = {
  href: string;
  icon: LucideIcon;
  key: string;
  label: string;
};

/**
 * 하단 탭: 기록(하루) → 계획 → 새 기록 → 돌아보기(인사이트) → 모아보기(보관함).
 * 운동·가계부·사람·장소·사진은 활동을 각자의 기준으로 모아 보는 '렌즈'라 보관함 안에 둔다.
 */
export const mobileNav: NavItem[] = [
  { label: "하루", href: "/m/day", key: "day", icon: CalendarDays },
  { label: "계획", href: "/m/plan", key: "plan", icon: ListChecks },
  { label: "+", href: "/m/record", key: "record", icon: Plus },
  { label: "인사이트", href: "/m/insights", key: "insights", icon: Sparkles },
  { label: "보관함", href: "/m/other", key: "other", icon: Archive },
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
