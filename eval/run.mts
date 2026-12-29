/**
 * Accuracy test.
 *   npm run eval                    word patterns only, no key needed
 *   npm run eval -- --ai            AI plus code checks (needs GROQ_API_KEY)
 *   npm run eval -- --plain         plain AI prompt with no code checks, for comparison
 *   add --holdout                   the 15 sealed requests. Keep these for the final test.
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { AiError, chat, extractWithAi } from "../src/lib/ai";
import { buildBrief } from "../src/lib/engine";
import { FIELDS, FIELD, isFieldKey } from "../src/lib/fields";
import { extractByRules } from "../src/lib/rules-extract";
import { findQuote } from "../src/lib/text";
import type { Status } from "../src/lib/types";
import { CASES, type Case } from "./cases";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const has = (f: string) => process.argv.includes(f);
const mode = has("--plain") ? "plain" : has("--ai") ? "ai" : "rules";
const set = has("--holdout") ? "holdout" : "dev";
const wait = Number(process.env.EVAL_WAIT_MS ?? 40_000);

interface Out { field: string; status: Status; value: string | null; quote: string | null }

const PLAIN = `Turn this client message into a project brief. For each field say whether it is confirmed, unclear or missing, and give the value and a supporting quote from the message. Fields: ${FIELDS.map((f) => `${f.key} (${f.label})`).join(", ")}.`;
const PLAIN_SCHEMA = {
  type: "object", additionalProperties: false, required: ["items"], properties: {
    items: { type: "array", items: { type: "object", additionalProperties: false, required: ["field", "status", "value", "quote"], properties: {
      field: { type: "string", enum: FIELDS.map((f) => f.key) }, status: { type: "string", enum: ["confirmed", "unclear", "missing"] }, value: { type: "string" }, quote: { type: "string" } } } },
  },
};

async function once(c: Case): Promise<Out[]> {
  if (mode === "rules") return buildBrief(c.text, extractByRules(c.text), "rules").items;
  if (mode === "ai") { const r = await extractWithAi(c.text); return buildBrief(c.text, r.points, "ai", r.vague).items; }
  return (JSON.parse(await chat({ system: PLAIN, user: c.text, schema: PLAIN_SCHEMA })) as { items: Out[] }).items;
}
async function run(c: Case): Promise<Out[] | null> {
  for (let n = 0; n < 3; n++) {
    try { return await once(c); } catch (e) {
      const code = e instanceof AiError ? e.code : "bad_output";
      if (code === "no_key") { console.error("Set GROQ_API_KEY in .env.local first."); process.exit(1); }
      const err = e instanceof AiError ? e : null;
      console.error(`${c.id}: ${code}, try ${n + 1} of 3. ${err?.detail ?? ""}`);
      if (code === "limit" && (n === 2 || (err?.retryAfter ?? 0) > 300)) {
        console.error("\nStopped, because the AI provider's limit has not cleared. No report was written. The message above says which limit it is.");
        process.exit(1);
      }
      const pause = code === "limit" ? Math.max(60, (err?.retryAfter ?? 0) + 5) : 5;
      if (n < 2) { console.error(`Waiting ${pause} seconds, then trying again. Leave this window open.`); await new Promise((r) => setTimeout(r, pause * 1000)); }
    }
  }
  return null;
}

const t = { runs: 0, failed: 0, shown: 0, quotes: 0, quotesFound: 0, falseConfirmed: 0, expected: 0, hit: 0, fields: 0, right: 0 };
const errors: string[] = [], sheet: string[] = [];

for (const c of CASES.filter((x) => x.set === set)) {
  if (t.runs && mode !== "rules") await new Promise((r) => setTimeout(r, wait));
  t.runs++;
  const items = await run(c);
  if (mode !== "rules") console.error(`${c.id}: ${items ? "done" : "failed"} (${t.runs} of 15)`);
  if (!items) { t.failed++; errors.push(`${c.id}: no result`); continue; }
  for (const i of items) {
    if (i.status !== "missing" && i.quote) { t.quotes++; if (findQuote(c.text, i.quote).length) t.quotesFound++; else errors.push(`${c.id}: quote not in text: "${i.quote}"`); }
    if (i.status === "confirmed") { t.shown++; sheet.push(`| ${c.id} | ${isFieldKey(i.field) ? FIELD[i.field].label : i.field} | ${i.value} | ${i.quote} |  |`); }
  }
  const sure = items.filter((i) => i.status === "confirmed");
  const multi = sure.filter((i) => isFieldKey(i.field) && FIELD[i.field].multi);
  for (const i of multi) if (!c.items.some((w) => (i.value ?? "").toLowerCase().includes(w))) { t.falseConfirmed++; errors.push(`${c.id}: false Confirmed ${i.field}: ${i.value}`); }
  for (const w of c.items) { t.expected++; if (multi.some((i) => (i.value ?? "").toLowerCase().includes(w))) t.hit++; else errors.push(`${c.id}: missed item: ${w}`); }
  for (const f of FIELDS.filter((x) => !x.multi)) {
    const want = c.fields[f.key] ?? "missing";
    const mine = items.filter((i) => i.field === f.key);
    const got: Status = mine.some((i) => i.status === "confirmed") ? "confirmed" : mine.some((i) => i.status === "unclear") ? "unclear" : "missing";
    t.fields++;
    if (got === want) t.right++; else errors.push(`${c.id}: ${f.key} should be ${want}, got ${got}`);
    if (got === "confirmed" && want !== "confirmed") t.falseConfirmed++;
    if (want === "confirmed") { t.expected++; if (got === "confirmed") t.hit++; }
  }
}

const pct = (a: number, b: number) => (b ? `${a} of ${b} (${Math.round((a / b) * 100)}%)` : "none");
const name = { rules: "Word patterns plus code checks (no AI)", ai: "AI plus code checks", plain: "Plain AI prompt, no code checks" }[mode];
const report = `# ${name}

${set === "dev" ? "15 development requests. The rules were adjusted while looking at these, so this is not an independent result." : "15 held-out requests."}
Run on ${new Date().toISOString().slice(0, 10)}.

| Measure | Result |
|---|---|
| Runs ending in a result | ${pct(t.runs - t.failed, t.runs)} |
| Displayed quotes found in the request | ${pct(t.quotesFound, t.quotes)} |
| False Confirmed labels | ${pct(t.falseConfirmed, t.shown)} of points shown as Confirmed |
| Clearly stated points that were confirmed | ${pct(t.hit, t.expected)} |
| Single fields given the expected label | ${pct(t.right, t.fields)} |

## Every difference from the expected labels
${errors.length ? errors.map((e) => `- ${e}`).join("\n") : "None"}

## For a person to judge: does the quote fully support the value?
| Request | Field | Value | Quote | Yes or no |
|---|---|---|---|---|
${sheet.join("\n")}
`;
mkdirSync("eval/results", { recursive: true });
writeFileSync(`eval/results/${mode}-${set}.md`, report);
console.log(report.split("\n## For a person")[0]);
