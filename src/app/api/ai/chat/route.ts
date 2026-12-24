import Anthropic from "@anthropic-ai/sdk";
import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { AI_TOOLS, ASSISTANT_SYSTEM_PROMPT, REVIEW_SYSTEM_PROMPT } from "@/features/insights/aiTools";

export const runtime = "nodejs";
export const maxDuration = 120;

const MODEL = process.env.ANTHROPIC_MODEL || "claude-opus-5-6";
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

type ChatRequest = {
  mode: "ask" | "review";
  messages: Anthropic.Beta.BetaMessageParam[];
};

/**
 * 기록 비서 / 회고 초안 프록시.
 * - 로그인한 dailyOS 사용자만 호출할 수 있다(Supabase 액세스 토큰 검증).
 * - 도구 실행은 클라이언트가 하고, 이 라우트는 모델 응답(content 블록)을 그대로 돌려준다.
 *   클라이언트는 받은 content를 수정 없이 다음 요청에 이어 붙인다(사고 블록 보존).
 */
export async function POST(request: Request) {
  if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) {
    return NextResponse.json({ error: "AI 키가 설정되지 않았습니다. 서버 환경 변수 ANTHROPIC_API_KEY를 설정해 주세요." }, { status: 503 });
  }

  const userId = await verifyUser(request);
  if (!userId) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  let body: ChatRequest;
  try {
    body = (await request.json()) as ChatRequest;
  } catch {
    return NextResponse.json({ error: "요청 형식이 올바르지 않습니다." }, { status: 400 });
  }
  if (!Array.isArray(body.messages) || body.messages.length === 0 || body.messages.length > 60) {
    return NextResponse.json({ error: "대화 길이가 올바르지 않습니다." }, { status: 400 });
  }

  const client = new Anthropic();
  const isReview = body.mode === "review";

  try {
    const response = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      thinking: { type: "adaptive" },
      output_config: { effort: isReview ? "high" : "medium" },
      cache_control: { type: "ephemeral" },
      system: isReview ? REVIEW_SYSTEM_PROMPT : ASSISTANT_SYSTEM_PROMPT,
      tools: isReview ? undefined : AI_TOOLS,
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
  return data.user.id;
}
