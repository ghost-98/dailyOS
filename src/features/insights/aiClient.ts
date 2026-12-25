"use client";

import type Anthropic from "@anthropic-ai/sdk";
import { supabase } from "@/lib/supabase";
import { buildRecordSearchItems } from "@/features/records/search/recordSearchItems";
import { buildDailyMetrics, findCorrelations, summarizePeriod, type InsightSources } from "@/features/insights/dailyMetrics";
import { addDays } from "@/features/calendar/dateUtils";
import type { WorkoutSetRecord } from "@/types/domain";

type Message = Anthropic.Beta.BetaMessageParam;
type ContentBlock = Anthropic.Beta.BetaContentBlock;

type ChatResult = { content: ContentBlock[]; stop_reason: string | null; error?: string };

export async function callAssistant(mode: "ask" | "review" | "report", messages: Message[]): Promise<ChatResult> {
  const session = supabase ? (await supabase.auth.getSession()).data.session : null;
  if (!session) throw new Error("로그인이 필요합니다.");
  const response = await fetch("/api/ai/chat", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify({ mode, messages }),
  });
  const payload = (await response.json()) as ChatResult & { error?: string };
  if (!response.ok) throw new AssistantError(payload.error ?? `AI 요청 실패 (${response.status})`, response.status);
  return payload;
}

/** AI 요청 실패. status 503은 서버에 AI 키가 없는 경우다. */
export class AssistantError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export type ToolContext = InsightSources & { workoutSets: WorkoutSetRecord[] };

const MAX_DAYS = 92;

function clampRange(input: Record<string, unknown>, maxDays = MAX_DAYS) {
  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const isDate = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
  let end = isDate(input.end_date) ? input.end_date : todayKey;
  let start = isDate(input.start_date) ? input.start_date : addDays(end, -29);
  if (start > end) [start, end] = [end, start];
  if (addDays(start, maxDays - 1) < end) start = addDays(end, -(maxDays - 1));
  return { start, end };
}

const inRange = (date: string, start: string, end: string) => date >= start && date <= end;

/** 도구 실행. 입력은 모델이 만든 값이므로 형식을 검증하고 범위를 제한한다. */
function runTool(name: string, rawInput: unknown, context: ToolContext): unknown {
  const input = (rawInput && typeof rawInput === "object" ? rawInput : {}) as Record<string, unknown>;

  if (name === "get_period_summary") {
    const { start, end } = clampRange(input, 366);
    return summarizePeriod(buildDailyMetrics(context, start, end));
  }

  if (name === "get_daily_metrics") {
    const { start, end } = clampRange(input);
    return buildDailyMetrics(context, start, end).map((day) => compact(day));
  }

  if (name === "find_patterns") {
    const { start, end } = clampRange(input);
    const patterns = findCorrelations(buildDailyMetrics(context, start, end));
    return patterns.length ? patterns : { note: "의미 있는 경향을 찾을 만큼 기록(특히 체크인)이 쌓이지 않았어요." };
  }

  if (name === "search_records") {
    const query = typeof input.query === "string" ? input.query.trim().toLowerCase() : "";
    if (!query) return { error: "query가 비어 있어요." };
    const hasRange = typeof input.start_date === "string" || typeof input.end_date === "string";
    const { start, end } = hasRange ? clampRange(input) : { start: "0000-01-01", end: "9999-12-31" };
    const terms = query.split(/\s+/).filter(Boolean);
    const items = buildRecordSearchItems(context.events, context.tasks, context.activities, context.expenses, context.incomes, context.dailyLogs, context.lifePhotos, context.weights,
      // 활동에서 온 운동은 activities로 이미 검색되므로 중복을 뺀다.
      context.workouts.filter((item) => !(item as { sourceActivityId?: string }).sourceActivityId));
    const hits = items
      .filter((item) => inRange(item.date, start, end))
      .filter((item) => {
        const haystack = [item.title, item.description, item.label, ...item.tags, ...(item.facts ?? []).map((fact) => fact.text)].join(" ").toLowerCase();
        return terms.every((term) => haystack.includes(term));
      })
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 40)
      .map((item) => ({ date: item.date, type: item.type, title: item.title, description: item.description, facts: item.facts?.map((fact) => `${fact.kind}:${fact.text}`) }));
    return { count: hits.length, hits };
  }

  if (name === "list_records") {
    const { start, end } = clampRange(input);
    const type = String(input.type ?? "");
    const limit = <T,>(rows: T[]) => rows.slice(0, 80);
    if (type === "activities") return limit(context.activities.filter((item) => inRange(item.date, start, end)).map((item) => compact({ date: item.date, time: [item.startTime, item.endTime].filter(Boolean).join("-"), title: item.title, category: item.category, place: item.placeName, people: item.companions, food: item.food, spend: item.expenseAmount, mood: item.mood, memo: item.memo })));
    if (type === "daily_logs") return limit(context.dailyLogs.filter((item) => inRange(item.date, start, end)).map((item) => ({ date: item.date, content: item.content, linked: item.linkedTargetTitle })));
    if (type === "tasks") return limit(context.tasks.filter((item) => inRange(item.scheduledDate, start, end)).map((item) => compact({ date: item.scheduledDate, title: item.title, status: item.status, priority: item.priority, deferred: item.deferredCount || undefined, recurrence: item.recurrence })));
    if (type === "workouts") {
      return limit(context.workouts.filter((item) => inRange(item.date, start, end)).map((item) => compact({
        date: item.date, type: item.type, title: item.title, minutes: item.durationMinutes, distanceKm: item.distanceKm, condition: item.condition, rpe: item.rpe, memo: item.memo,
        sets: context.workoutSets.filter((set) => set.sessionId === item.id && !set.isWarmup).map((set) => `${set.exerciseName} ${set.weightKg ?? 0}kg×${set.reps ?? 0}`),
      })));
    }
    if (type === "checkins") return limit(context.checkins.filter((item) => inRange(item.date, start, end)).map((item) => compact({ ...item, id: undefined })));
    if (type === "expenses") return limit(context.expenses.filter((item) => inRange(item.date, start, end)).map((item) => ({ date: item.date, title: item.title, amount: item.amount, category: item.category })));
    if (type === "weights") return limit(context.weights.filter((item) => inRange(item.date, start, end)).map((item) => compact({ date: item.date, kg: item.weightKg, muscle: item.muscleMassKg, fat: item.bodyFatPercent })));
    return { error: `알 수 없는 유형: ${type}` };
  }

  return { error: `알 수 없는 도구: ${name}` };
}

function compact<T extends object>(value: T): Partial<T> {
  return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined && item !== null && item !== "" && !(Array.isArray(item) && item.length === 0) && !(typeof item === "object" && !Array.isArray(item) && Object.keys(item as object).length === 0))) as Partial<T>;
}

type AssistantTurnEvent = { kind: "tool"; name: string; input: unknown } | { kind: "assistant"; content: ContentBlock[] };

/**
 * 한 질문에 대한 도구 루프. 대화 기록(messages)은 받은 그대로 덧붙이기만 한다(append-only).
 */
export async function runAssistantTurn(history: Message[], question: string, context: ToolContext, onEvent: (event: AssistantTurnEvent) => void) {
  const messages: Message[] = [...history, { role: "user", content: question }];
  for (let step = 0; step < 8; step += 1) {
    const result = await callAssistant("ask", messages);
    messages.push({ role: "assistant", content: result.content });
    onEvent({ kind: "assistant", content: result.content });
    if (result.stop_reason !== "tool_use") {
      if (result.error) throw new Error(result.error);
      return messages;
    }
    const toolUses = result.content.filter((block): block is Anthropic.Beta.BetaToolUseBlock => block.type === "tool_use");
    const toolResults: Anthropic.Beta.BetaToolResultBlockParam[] = toolUses.map((block) => {
      onEvent({ kind: "tool", name: block.name, input: block.input });
      try {
        return { type: "tool_result", tool_use_id: block.id, content: JSON.stringify(runTool(block.name, block.input, context)) };
      } catch (error) {
        return { type: "tool_result", tool_use_id: block.id, is_error: true, content: error instanceof Error ? error.message : "도구 실행 실패" };
      }
    });
    messages.push({ role: "user", content: toolResults });
  }
  throw new Error("답을 정리하는 데 단계가 너무 많이 필요했어요. 기간을 좁혀 다시 물어봐 주세요.");
}

export function extractText(content: ContentBlock[]) {
  return content.filter((block): block is Anthropic.Beta.BetaTextBlock => block.type === "text").map((block) => block.text).join("\n").trim();
}
