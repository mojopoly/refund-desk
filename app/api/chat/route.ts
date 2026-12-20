import type Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import { z } from "zod";
import { anthropicApi, DEFAULT_MODEL, runTurn } from "@/lib/agent";

export const runtime = "nodejs";
export const maxDuration = 60;

const Body = z.object({
  message: z.string().trim().min(1).max(2000),
  // The transcript the previous response returned, sent back as is. Thinking blocks must stay untouched.
  history: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.unknown() })).max(60),
});

// Best effort limiter for a public demo. Each serverless instance has its own map, so put
// Vercel Firewall rate limiting in front for anything real.
const WINDOW_MS = 10 * 60_000;
const LIMIT = Number(process.env.DEMO_RATE_LIMIT ?? 20);
const hits = new Map<string, number[]>();
function limited(ip: string) {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > LIMIT;
}

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (limited(ip)) return NextResponse.json({ error: "Demo limit reached. Try again in a few minutes." }, { status: 429 });

  const raw = await req.text();
  if (raw.length > 300_000) return NextResponse.json({ error: "Conversation too long. Start a new one." }, { status: 413 });
  const parsed = Body.safeParse(JSON.parse(raw || "{}"));
  if (!parsed.success) return NextResponse.json({ error: "Bad request" }, { status: 400 });

  try {
    const result = await runTurn({
      api: anthropicApi(),
      history: parsed.data.history as Anthropic.Beta.BetaMessageParam[],
      userMessage: parsed.data.message,
      model: process.env.AGENT_MODEL ?? DEFAULT_MODEL,
      effort: "medium",
    });
    return NextResponse.json({
      reply: result.reply,
      transcript: result.transcript,
      trace: result.ledger,
      usd: result.usd,
      tokens: { input: result.input_tokens, output: result.output_tokens },
      model_calls: result.model_calls,
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "The agent hit an error. Try again." }, { status: 502 });
  }
}
