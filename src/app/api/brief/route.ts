import { AiError, extractWithAi } from "@/lib/ai";
import { buildBrief } from "@/lib/engine";
import { MAX_TEXT, MIN_TEXT } from "@/lib/fields";
import { createLimiter } from "@/lib/rate-limit";
import { extractByRules } from "@/lib/rules-extract";

export const maxDuration = 30;
const allow = createLimiter(Number(process.env.RATE_LIMIT) || 10, 60_000);
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(req: Request) {
  const raw = await req.text();
  if (raw.length > MAX_TEXT * 8) return reply({ error: "too_long" }, 413);
  let text: unknown;
  try { text = (JSON.parse(raw) as { text?: unknown } | null)?.text; } catch { return reply({ error: "bad_request" }, 400); }
  if (typeof text !== "string" || text.trim().length < MIN_TEXT) return reply({ error: "too_short" }, 400);
  if (text.length > MAX_TEXT) return reply({ error: "too_long" }, 413);

  const visitor = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!allow(visitor)) return reply({ brief: buildBrief(text, extractByRules(text), "rules"), fallback: "busy" });

  try {
    const ai = await extractWithAi(text);
    return reply({ brief: buildBrief(text, ai.points, "ai", ai.vague) });
  } catch (e) {
    const code = e instanceof AiError ? e.code : "http";
    // Only the error code is logged. The client's text never is.
    if (code !== "no_key") console.error("ai_failed", code);
    return reply({ brief: buildBrief(text, extractByRules(text), "rules"), fallback: code });
  }
}
