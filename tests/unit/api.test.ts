import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_TEXT } from "@/lib/fields";
import { createLimiter } from "@/lib/rate-limit";

const TEXT = "Need a website with a menu page. Budget is ₹20,000.";
const send = async (body: string, ip = Math.random().toString()) => {
  const { POST } = await import("@/app/api/brief/route");
  return POST(new Request("http://x/api/brief", { method: "POST", body, headers: { "x-forwarded-for": ip } }));
};
const groq = (content: string, status = 200) => vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status })));

beforeEach(() => { vi.stubEnv("GROQ_API_KEY", "test"); });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("POST /api/brief", () => {
  it("checks the AI's answer before returning it", async () => {
    groq(JSON.stringify({ points: [
      { field: "deliverable", value: "Menu page", quote: "a menu page" },
      { field: "launch_date", value: "1 March 2027", quote: "by 1 March 2027" },
      { field: "nonsense", value: "x", quote: "website" },
    ], vague_terms: [] }));
    const { brief } = await (await send(JSON.stringify({ text: TEXT }))).json();
    expect(brief.mode).toBe("ai");
    expect(brief.items.find((i: { field: string }) => i.field === "deliverable").status).toBe("confirmed");
    expect(brief.items.find((i: { field: string }) => i.field === "launch_date").status).toBe("missing");
    expect(brief.discarded).toHaveLength(1);
  });
  it.each([["server error", "{}", 500, "http"], ["usage limit", "{}", 429, "limit"], ["broken output", "not json", 200, "bad_output"]])("falls back on %s without logging the text", async (_, content, status, code) => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    groq(content, status);
    const res = await send(JSON.stringify({ text: TEXT }));
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body).toMatchObject({ fallback: code, brief: { mode: "rules" } });
    expect(JSON.stringify(log.mock.calls)).not.toContain("menu");
  });
  it("works without a key", async () => {
    vi.stubEnv("GROQ_API_KEY", "");
    expect(await (await send(JSON.stringify({ text: TEXT }))).json()).toMatchObject({ fallback: "no_key" });
  });
  it("rejects bad input", async () => {
    expect((await send("nope")).status).toBe(400);
    expect((await send("null")).status).toBe(400);
    expect((await send(JSON.stringify({ text: " " }))).status).toBe(400);
    expect((await send(JSON.stringify({ text: "a".repeat(MAX_TEXT + 1) }))).status).toBe(413);
  });
  it("stops calling the AI after ten requests a minute from one visitor", async () => {
    groq(JSON.stringify({ points: [], vague_terms: [] }));
    for (let n = 0; n < 10; n++) await send(JSON.stringify({ text: TEXT }), "same");
    expect(await (await send(JSON.stringify({ text: TEXT }), "same")).json()).toMatchObject({ fallback: "busy" });
    expect(fetch).toHaveBeenCalledTimes(10);
  });
});

it("limiter frees up after the window", () => {
  const allow = createLimiter(1, 1000);
  expect([allow("a", 0), allow("a", 500), allow("b", 500), allow("a", 1001)]).toEqual([true, false, true, true]);
});
