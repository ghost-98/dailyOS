"use client";

import type { ReactNode } from "react";
import { SectionCard } from "@/components/ui/SectionCard";

type OtherTabShellProps = {
  children?: ReactNode;
  className?: string;
  title: string;
};

/**
 * 보관함 렌즈의 공통 틀. 위의 전환 탭이 이미 렌즈 이름을 보여 주므로 제목은
 * 화면에 다시 쓰지 않고(스크린리더용으로만 둔다) 동작 버튼은 각 렌즈의 기간 줄에 둔다.
 */
export function OtherTabShell({ children, className = "", title }: OtherTabShellProps) {
  return (
    <SectionCard aria-label={title} className={`other-tab-shell ui-workspace-panel ${className}`.trim()}>
      <h2 className="os-visually-hidden">{title}</h2>
      <div className="other-tab-shell__body">{children}</div>
    </SectionCard>
  );
}
