"use client";

import { useRef, useState } from "react";
import type Anthropic from "@anthropic-ai/sdk";
import { ArrowUp, Bot, RotateCcw } from "lucide-react";
import { AssistantError, extractText, runAssistantTurn, type ToolContext } from "@/features/insights/aiClient";
import { RichAnswer } from "@/features/insights/RichAnswer";

type Bubble = { role: "user" | "assistant" | "tool"; text: string };

const TOOL_LABELS: Record<string, string> = {
  find_patterns: "패턴 분석",
  get_daily_metrics: "날짜별 지표 확인",
  get_period_summary: "기간 요약 확인",
  list_records: "기록 목록 확인",
  search_records: "기록 검색",
};

const SUGGESTIONS = [
  "이번 달 나는 어떻게 지냈어?",
  "작년 이맘때 나는 뭘 했어?",
  "기분이 좋았던 날들의 공통점은?",
  "요즘 가장 자주 만난 사람과 주로 한 일",
  "최근 수면과 컨디션 관계를 알려줘",
  "요즘 운동이 꾸준한지 점검해줘",
];

/** 기록 비서: 도구로 내 기록을 직접 조회해 근거와 함께 답한다. */
export function AssistantChat({ context }: { context: ToolContext }) {
  const [history, setHistory] = useState<Anthropic.Beta.BetaMessageParam[]>([]);
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const [text, setText] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  const ask = async (question: string) => {
    const trimmed = question.trim();
    if (!trimmed || isBusy) return;
    setText("");
    setError("");
    setIsBusy(true);
    const today = new Date();
    const dated = history.length === 0 ? `[오늘: ${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")} (${"일월화수목금토"[today.getDay()]})]\n${trimmed}` : trimmed;
    setBubbles((current) => [...current, { role: "user", text: trimmed }]);
    try {
      const next = await runAssistantTurn(history, dated, context, (event) => {
        if (event.kind === "tool") setBubbles((current) => [...current, { role: "tool", text: TOOL_LABELS[event.name] ?? event.name }]);
        if (event.kind === "assistant") {
          const answer = extractText(event.content);
          if (answer) setBubbles((current) => [...current, { role: "assistant", text: answer }]);
        }
        window.requestAnimationFrame(() => endRef.current?.scrollIntoView({ block: "end", behavior: "smooth" }));
      });
      setHistory(next);
    } catch (caught) {
      setError(caught instanceof AssistantError && caught.status === 503 ? "AI가 아직 연결되지 않았어요. 서버에 Anthropic API 키(ANTHROPIC_API_KEY)를 설정하면 쓸 수 있어요." : caught instanceof Error ? caught.message : "답을 받지 못했어요.");
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <section className="os-card assistant" aria-label="기록 비서">
      <div className="os-card__head">
        <strong><Bot aria-hidden size={16} /> 기록 비서</strong>
        {bubbles.length ? <button className="os-icon-btn" onClick={() => { setHistory([]); setBubbles([]); setError(""); }} title="새 대화" type="button" aria-label="새 대화"><RotateCcw aria-hidden size={15} /></button> : null}
      </div>
      {bubbles.length === 0 ? (
        <div className="os-chip-row">
          {SUGGESTIONS.map((suggestion) => <button className="os-chip" key={suggestion} onClick={() => void ask(suggestion)} type="button">{suggestion}</button>)}
        </div>
      ) : (
        <div className="assistant__log" aria-live="polite">
          {bubbles.map((bubble, index) => (
            <div className={`assistant__bubble assistant__bubble--${bubble.role}`} key={index}>
              {bubble.role === "tool" ? `🔎 ${bubble.text}` : bubble.role === "assistant" ? <RichAnswer text={bubble.text} /> : bubble.text}
            </div>
          ))}
          {isBusy ? <div className="assistant__bubble assistant__bubble--tool">생각하는 중…</div> : null}
          <div ref={endRef} />
        </div>
      )}
      {error ? <p className="os-error">{error}</p> : null}
      <div className="quick-capture__field">
        <input aria-label="기록 비서에게 묻기" disabled={isBusy} onChange={(event) => setText(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.nativeEvent.isComposing) { event.preventDefault(); void ask(text); } }} placeholder="내 기록에 대해 물어보세요" value={text} />
        <button aria-label="보내기" className="quick-capture__button" disabled={isBusy || !text.trim()} onClick={() => void ask(text)} type="button"><ArrowUp aria-hidden size={16} /></button>
      </div>
      <p className="os-muted os-fineprint">질문과 필요한 기록 일부가 답변 생성을 위해 Anthropic API로 전송됩니다.</p>
    </section>
  );
}
