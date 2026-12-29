import { checkDate, currencies, facts, numbers, unsupportedFacts } from "./facts";
import { FIELDS, FIELD, isFieldKey } from "./fields";
import { clean, findQuote, sentenceAround } from "./text";
import type { Brief, Candidate, Discarded, FieldKey, Item, Span, VagueFlag } from "./types";
import { findVague } from "./vague";
import { extractByRules } from "./rules-extract";

type Verdict =
  | { kind: "confirmed"; span: Span; reason: string }
  | { kind: "unclear"; span: Span; reason: string }
  | { kind: "discard"; reason: string };
type Kept = Exclude<Verdict, { kind: "discard" }>;

const slice = (t: string, s: Span) => t.slice(s.start, s.end);
const overlaps = (a: Span, b: Span) => a.start < b.end && b.start < a.end;

const STOP = new Set(["the", "a", "an", "and", "or", "of", "for", "to", "with", "page", "pages", "form", "system", "online", "website", "site", "item"]);
const stems = (s: string) => (clean(s).match(/[\p{L}\p{N}\p{M}]{2,}/gu) ?? []).map((w) => w.slice(0, 5));

/** A value must reuse the client's own words, so a real quote cannot carry an unrelated conclusion. */
function sharesWords(value: string, quote: string): boolean {
  const q = new Set(stems(quote));
  const all = stems(value);
  const strong = all.filter((w) => !STOP.has(w) && ![...STOP].some((s) => s.slice(0, 5) === w));
  return (strong.length ? strong : all).some((w) => q.has(w));
}

const NEG_BEFORE = /\b(?:don'?t|do not|doesn'?t|not|no|without|skip|avoid|never|nahi)\b(?:\s+\S+){0,4}\s*$/i;
const NEG_AFTER = /^\s*(?:page|section|feature)?s?\s*(?:is|are|isn'?t|aren'?t)?\s*(?:not\s+(?:needed|required|necessary)|n't\s+(?:needed|required)|nahi)/i;
const HEDGE_BEFORE = /\b(?:maybe|perhaps|possibly|probably|might|may want|not sure|thinking (?:of|about)|considering|if possible|later on|shayad|undecided|wondering)\b/i;
const HEDGE_AFTER = /\b(?:maybe|perhaps|if possible|later on|in future|in the future|would be nice|nice to have|not sure|optional|but not now)\b/i;

function mood(text: string, span: Span): "excluded" | "undecided" | null {
  const s = sentenceAround(text, span);
  const before = clean(text.slice(s.start, span.start)).split(/ but |, (?:we|i) (?:need|want) /).at(-1)! + " ";
  const after = (" " + clean(text.slice(span.end, s.end))).split(/,| and | but /)[0]!;
  if (NEG_BEFORE.test(before.split(",").at(-1)!.replace(/\bnot sure\b/g, "")) || NEG_AFTER.test(" " + after)) return "excluded";
  if (HEDGE_BEFORE.test(before) || HEDGE_AFTER.test(after)) return "undecided";
  return null;
}

const WHOLE_PROJECT = /^(?:an?\s+|the\s+|our\s+)?(?:new\s+)?(?:web ?site|site|(?:web|mobile|android|ios)?\s?app|online (?:store|shop)|e-?commerce (?:web ?site|site|store))$/i;
const CLOSED = /\b(?:only|just|that'?s all|that is all|nothing else|nothing more|in total|bas itna)\b/i;
const WHO = /\b(?:i|we|i'?ll|we'?ll|our|my|us|you|your|yours|you'?ll|client|team|hum|ham|aap|main)\b/i;
const NEEDS: Partial<Record<FieldKey, [RegExp, string]>> = {
  text_owner: [/\b(?:text|texts|content|contents|copy|copywriting|write|writing|written|words|wording|descriptions?|articles?)\b/i, "does not mention the written text"],
  image_owner: [/\b(?:photos?|images?|pictures?|pics?|logos?|photography|photographer|foto|videos?|graphics?|illustrations?)\b/i, "does not mention photos or images"],
  hosting: [/\b(?:domain|hosting|host|hosted|url|server|godaddy|hostinger)\b/i, "does not mention a domain or hosting"],
  done: [/\b(?:done|finish(?:ed)?|complete[d]?|approv(?:e|es|al|ed)|accept(?:ed|ance)?|sign(?:ed|s)?[ -]?off|final payment)\b/i, "does not say what finished means"],
};

/** Decides the label for one suggestion whose quote is known to be in the text. */
function judge(text: string, c: Candidate, span: Span, vague: VagueFlag[], pages: number): Verdict {
  const quote = slice(text, span);
  const unclear = (reason: string): Verdict => ({ kind: "unclear", span, reason });

  if (FIELD[c.field].multi) {
    const m = mood(text, span);
    if (m === "excluded") return { kind: "discard", reason: "The client appears to say this is not wanted" };
    if (m === "undecided") return unclear("The client sounds undecided");
  }
  // Only the fixed word list can change a label. Terms the AI finds vague are marked in the message, nothing more.
  const word = vague.find((v) => v.by === "list" && overlaps(v.span, span));
  if (word) return unclear(`"${word.term}" ${word.reason}`);
  if (unsupportedFacts(c.value, quote).length) return unclear("The suggested answer contained a number, date or currency the client did not write here");
  if (!sharesWords(c.value, quote)) return unclear("These words do not clearly state the answer");

  const sentence = slice(text, sentenceAround(text, span));
  switch (c.field) {
    case "launch_date": {
      const d = checkDate(quote);
      if (d === "none") return unclear("This is not a calendar date");
      if (d === "ambiguous") return unclear("The day and month could be read either way round");
      if (/\b(?:photos?|images?|pictures?|content|text|logo)\b/i.test(sentence) && /\b(?:send|share|provide|give|receive)\b/i.test(sentence) && !/\b(?:launch|live|deliver(?:ed|y)?|deadline|go live)\b/i.test(sentence))
        return unclear("This date appears to be about sending material, not the launch");
      break;
    }
    case "budget":
      if (!numbers(quote).length) return unclear("No amount is given");
      if (!currencies(quote).length) return unclear("No currency is given");
      break;
    case "page_list": {
      const n = numbers(quote)[0];
      if (!CLOSED.test(quote) && n !== undefined && n > Math.max(1, pages)) return unclear("A total is given, but not every page is named");
      if (!CLOSED.test(quote) && n === undefined) return unclear("The client does not say the list is complete");
      break;
    }
    case "text_owner": case "image_owner": case "hosting": case "done":
      if (isQuestion(text, span)) return unclear("The client asks this as a question");
      if ((c.field === "text_owner" || c.field === "image_owner") && !WHO.test(quote)) return unclear("The client does not say who is responsible");
  }
  const need = NEEDS[c.field];
  if (need && !need[0].test(quote)) return unclear(`This quote ${need[1]}`);
  return { kind: "confirmed", span, reason: "Stated in the client's text" };
}

/** Shrinks a long quote to the value when the client literally wrote the value inside it. */
function narrow(text: string, c: Candidate, spans: Span[]): Span[] {
  if (!FIELD[c.field].multi && c.field !== "project_type") return spans;
  const inner = findQuote(text, c.value).filter((i) => spans.some((s) => i.start >= s.start && i.end <= s.end));
  return inner.length ? inner : spans;
}

const isQuestion = (text: string, span: Span) => text[sentenceAround(text, span).end] === "?" || slice(text, span).trimEnd().endsWith("?");
const cap = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);

/** Turns suggestions into a labelled brief. Nothing an extractor returns can set a label directly. */
export function buildBrief(text: string, suggested: Candidate[], mode: Brief["mode"], aiVague: { quote: string; reason: string }[] = []): Brief {
  const vague = findVague(text);
  for (const v of aiVague) {
    const span = findQuote(text, v.quote)[0];
    if (!span || v.quote.trim().split(/\s+/).length > 4 || vague.some((x) => overlaps(x.span, span))) continue;
    vague.push({ term: slice(text, span), reason: "may be too vague to act on", kind: "other", by: "ai", span });
  }
  vague.sort((a, b) => a.span.start - b.span.start);

  // Dates and amounts are always double-checked by code, so a second, different answer is not hidden.
  const extra = mode === "ai" ? extractByRules(text).filter((c) => c.field === "launch_date" || c.field === "budget") : [];
  const candidates = [...suggested, ...extra].filter((c) => isFieldKey(c.field) && c.value.trim())
    // "Website" on its own is what is being built, not a separate item to tick off.
    .map((c): Candidate => (FIELD[c.field].multi && WHOLE_PROJECT.test(c.value.trim()) ? { ...c, field: "project_type" } : c));

  const discarded: Discarded[] = [];
  const multi: Item[] = [];
  const single = new Map<FieldKey, { v: Kept; c: Candidate }[]>();
  const drop = (c: Candidate, reason: string) => discarded.push({ field: c.field, value: c.value, quote: c.quote, reason });

  const ordered = [...candidates].sort((a, b) => Number(!FIELD[a.field].multi) - Number(!FIELD[b.field].multi));
  for (const c of ordered) {
    const found = findQuote(text, c.quote);
    if (!found.length) { drop(c, "Its quote is not in the client's text"); continue; }
    const spans = narrow(text, c, found);
    const pages = multi.filter((i) => i.field === "deliverable" && i.status === "confirmed").length;
    const verdicts = spans.map((s) => judge(text, c, s, vague, pages));
    const good = verdicts.find((v): v is Kept => v.kind === "confirmed");
    const weak = verdicts.find((v): v is Kept => v.kind === "unclear");
    const no = verdicts.find((v) => v.kind === "discard");

    if (FIELD[c.field].multi) {
      const best = good ?? weak;
      if (!best) { drop(c, no?.kind === "discard" ? no.reason : "Not supported"); continue; }
      const conflict = Boolean(no);
      const confirmed = best.kind === "confirmed" && !conflict;
      const value = cap(c.value.trim());
      const twin = multi.find((i) => clean(i.value ?? i.quote ?? "") === clean(value) || (i.span && !confirmed && overlaps(i.span, best.span)) ||
        (i.span && i.span.start === best.span.start && i.span.end === best.span.end && clean(i.value ?? "") === clean(value)));
      if (twin) { if (twin.status === "unclear" && confirmed) Object.assign(twin, { status: "confirmed", value, quote: slice(text, best.span), span: best.span, reason: best.reason }); continue; }
      multi.push({
        id: `${c.field}-${multi.length}`, field: c.field, status: confirmed ? "confirmed" : "unclear", value: confirmed ? value : null,
        quote: slice(text, best.span), span: best.span,
        reason: conflict ? "The client asks for this in one place and rules it out in another" : best.reason,
      });
    } else {
      const v = good ?? weak;
      if (v) single.set(c.field, [...(single.get(c.field) ?? []), { v, c }]);
    }
  }

  const items: Item[] = [];
  for (const f of FIELDS) {
    if (f.multi) {
      const mine = multi.filter((i) => i.field === f.key);
      items.push(...mine);
      if (!mine.length && f.key === "feature") items.push(missing(f.key, "Not mentioned"));
      continue;
    }
    items.push(resolveSingle(text, f.key, single.get(f.key) ?? [], vague));
  }
  const textItem = items.find((i) => i.field === "text_owner")!;
  if (textItem.status === "missing" && items.some((i) => i.field === "image_owner" && i.status !== "missing")) textItem.reason = "Only photos or images are mentioned";

  return { mode, items, vague, discarded, suspicious: looksLikeInstructions(text) };
}

const missing = (field: FieldKey, reason: string): Item => ({ id: field, field, status: "missing", value: null, quote: null, span: null, reason });

function resolveSingle(text: string, field: FieldKey, list: { v: Kept; c: Candidate }[], vague: VagueFlag[]): Item {
  if (field === "launch_date" || field === "budget") {
    const solid = list.filter(({ v }) => field === "budget" ? numbers(slice(text, v.span)).length : checkDate(slice(text, v.span)) !== "none")
      .filter(({ v }) => !v.reason.startsWith("This date appears"));
    for (const a of solid) for (const b of solid) {
      if (overlaps(a.v.span, b.v.span)) continue;
      const fa = facts(slice(text, a.v.span)), fb = facts(slice(text, b.v.span));
      const sub = [...fa].every((x) => fb.has(x)) || [...fb].every((x) => fa.has(x));
      if (!sub) {
        const [x, y] = a.v.span.start < b.v.span.start ? [a, b] : [b, a];
        return {
          id: field, field, status: "unclear", value: null, quote: slice(text, x!.v.span), span: x!.v.span,
          other: { quote: slice(text, y!.v.span), span: y!.v.span }, reason: "The client gives two different answers",
        };
      }
    }
  }
  const hit = list.find((l) => l.v.kind === "confirmed") ?? list[0];
  if (hit) {
    const ok = hit.v.kind === "confirmed";
    return { id: field, field, status: ok ? "confirmed" : "unclear", value: ok ? cap(hit.c.value.trim()) : null, quote: slice(text, hit.v.span), span: hit.v.span, reason: hit.v.reason };
  }
  // The word list alone is enough to mark these fields unclear.
  const kind = ({ style: "style", launch_date: "date", budget: "budget", page_list: "scope" } as Partial<Record<FieldKey, string>>)[field];
  const flag = vague.find((v) => v.kind === kind);
  if (flag) return { id: field, field, status: "unclear", value: null, quote: slice(text, flag.span), span: flag.span, reason: `"${flag.term}" ${flag.reason}` };
  return missing(field, "Not mentioned");
}

export function looksLikeInstructions(text: string): boolean {
  return /\b(?:ignore|disregard|forget)\b.{0,30}\b(?:instructions?|rules?|prompts?|above|previous)\b|\bmark\b.{0,30}\bconfirmed\b|\bsystem\s*(?:prompt|message|:)|\byou are (?:now )?an? (?:ai|assistant|language model)\b/is.test(text);
}
