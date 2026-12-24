"use client";

import Link from "next/link";
import { Sparkles } from "lucide-react";
import { KeywordSearchPanel } from "@/features/screens/search/KeywordSearchPanel";

/** 검색은 찾기만 한다. 기록에 대해 묻는 AI 대화는 인사이트의 '물어보기' 한곳에 둔다. */
export function SearchView() {
  return (
    <div className="life-tab-panel">
      <div className="life-search-shell">
        <KeywordSearchPanel />
        <Link className="search-ask-link" href="/m/insights?view=ask">
          <Sparkles aria-hidden size={15} />
          <span>찾는 대신 물어보기 — “지난달 운동 몇 번 했지?”</span>
        </Link>
      </div>
    </div>
  );
}
