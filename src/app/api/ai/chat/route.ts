import Anthropic from "@anthropic-ai/sdk";
import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { AI_TOOLS, ASSISTANT_SYSTEM_PROMPT, REPORT_SYSTEM_PROMPT, REVIEW_SYSTEM_PROMPT } from "@/features/insights/aiTools";

export const runtime = "nodejs";
export const maxDuration = 120;

const MODEL = process.env.ANTHROPIC_MODEL || "claude-opus-5-6";
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
/** 사용자당 하루 AI 요청 수 상한(도구 호출 한 번도 1회). 비용 보호용. */
const DAILY_LIMIT = Number(process.env.AI_DAILY_LIMIT || 100);
/** 쉼표로 구분한 이메일 목록. 비워 두면 로그인한 모든 사용자가 쓸 수 있다. */
const ALLOWED_EMAILS = (process.env.AI_ALLOWED_EMAILS ?? "").split(",").map((item) => item.trim().toLowerCase()).filter(Boolean);
const MAX_BODY_BYTES = 600_000;

type ChatRequest = {
  mode: "ask" | "review" | "report";
  messages: Anthropic.Beta.BetaMessageParam[];
};

/**
 * 기록 비서 / 회고 초안 프록시.
 * - 로그인한 dailyOS 사용자만 호출할 수 있다(Supabase 액세스 토큰 검증).
 * - 비용 보호: AI_ALLOWED_EMAILS(선택)로 쓸 수 있는 사람을 제한하고, 사용자별 하루 요청 수를 DB에서 센다.
 * - 도구 실행은 클라이언트가 하고, 이 라우트는 모델 응답(content 블록)을 그대로 돌려준다.
 *   클라이언트는 받은 content를 수정 없이 다음 요청에 이어 붙인다(사고 블록 보존).
 */
export async function POST(request: Request) {
  if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) {
    return NextResponse.json({ error: "AI 키가 설정되지 않았습니다. 서버 환경 변수 ANTHROPIC_API_KEY를 설정해 주세요." }, { status: 503 });
  }

  const user = await verifyUser(request);
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  if (ALLOWED_EMAILS.length && !ALLOWED_EMAILS.includes((user.email ?? "").toLowerCase())) {
    return NextResponse.json({ error: "이 계정은 AI 기능을 쓸 수 없어요." }, { status: 403 });
  }

  let body: ChatRequest;
  try {
    const raw = await request.text();
    if (raw.length > MAX_BODY_BYTES) return NextResponse.json({ error: "대화가 너무 길어요. 새 대화로 시작해 주세요." }, { status: 413 });
    body = JSON.parse(raw) as ChatRequest;
  } catch {
    return NextResponse.json({ error: "요청 형식이 올바르지 않습니다." }, { status: 400 });
  }
  if (!Array.isArray(body.messages) || body.messages.length === 0 || body.messages.length > 60) {
    return NextResponse.json({ error: "대화 길이가 올바르지 않습니다." }, { status: 400 });
  }

  const quota = await consumeQuota(user.token);
  if (quota === "exceeded") return NextResponse.json({ error: `오늘 AI 사용량(${DAILY_LIMIT}회)을 다 썼어요. 내일 다시 써 주세요.` }, { status: 429 });

  const client = new Anthropic();
  const isReview = body.mode === "review";
  const isReport = body.mode === "report";

  try {
    const response = await client.beta.messages.create({
      model: MODEL,
      max_tokens: isReport ? 4000 : 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      thinking: { type: "adaptive" },
      output_config: { effort: isReview ? "high" : isReport ? "low" : "medium" },
      cache_control: { type: "ephemeral" },
      system: isReview ? REVIEW_SYSTEM_PROMPT : isReport ? REPORT_SYSTEM_PROMPT : ASSISTANT_SYSTEM_PROMPT,
      tools: isReview || isReport ? undefined : AI_TOOLS,
      messages: body.messages,
    });

    if (response.stop_reason === "refusal") {
      return NextResponse.json({ content: response.content, stop_reason: "refusal", error: "이 요청에는 답할 수 없어요. 질문을 바꿔 보세요." });
    }
    return NextResponse.json({ content: response.content, stop_reason: response.stop_reason, model: response.model });
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) return NextResponse.json({ error: "요청이 많아요. 잠시 후 다시 시도해 주세요." }, { status: 429 });
    if (error instanceof Anthropic.AuthenticationError) return NextResponse.json({ error: "AI 키 인증에 실패했습니다. 서버 설정을 확인해 주세요." }, { status: 502 });
    if (error instanceof Anthropic.BadRequestError) return NextResponse.json({ error: `요청을 처리하지 못했어요: ${error.message}` }, { status: 400 });
    if (error instanceof Anthropic.APIError) return NextResponse.json({ error: `AI 서버 오류(${error.status})` }, { status: 502 });
    console.error("AI chat failed", error);
    return NextResponse.json({ error: "AI 응답을 받지 못했어요." }, { status: 500 });
  }
}

async function verifyUser(request: Request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token || !supabaseUrl || !supabaseAnonKey) return null;
  const supabase = createClient(supabaseUrl, supabaseAnonKey, { auth: { persistSession: false } });
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return null;
  return { id: data.user.id, email: data.user.email, token };
}

/**
 * 하루 사용량을 1 올리고 상한을 넘었는지 본다. 집계는 DB 함수(consume_ai_quota)가
 * 사용자 본인 행만 원자적으로 올린다 — 사용자가 직접 수치를 바꿀 수 없다.
 * patch.sql 적용 전(함수 없음)에는 막지 않는다.
 */
async function consumeQuota(token: string): Promise<"ok" | "exceeded"> {
  if (!supabaseUrl || !supabaseAnonKey) return "ok";
  const supabase = createClient(supabaseUrl, supabaseAnonKey, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${token}` } } });
  const { data, error } = await supabase.rpc("consume_ai_quota", { daily_limit: DAILY_LIMIT });
  if (error) {
    if (error.code === "PGRST202" || error.code === "42883") return "ok";
    console.error("AI quota check failed", error);
    return "exceeded";
  }
  return data === false ? "exceeded" : "ok";
}
