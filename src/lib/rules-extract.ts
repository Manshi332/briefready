import { DATE_RE } from "./facts";
import { sentenceAround } from "./text";
import type { Candidate } from "./types";

/**
 * Word patterns used when the AI is off or unavailable. They only recognise common phrasings,
 * and their suggestions pass through the same checks as the AI's.
 */
const PAGE = "home|landing|about(?: us)?|menu|contact(?: us)?|gallery|services?|products?|pricing|price|blog|faq|testimonials?|reviews?|team|portfolio|booking|careers?|events?|courses?|shop|donation|admissions?";
const ITEM = "logo|business cards?|brochure|flyers?|posters?|banners?|letterhead|social media posts?|visiting cards?";
const FEATURE = "contact form|enquiry form|inquiry form|booking form|booking system|online booking|appointment booking|online ordering|online payments?|payment gateway|upi payments?|shopping cart|checkout|log ?in|sign ?up|user accounts?|search bar|newsletter signup|newsletter|whatsapp (?:button|chat|link)|live chat|google maps?|admin panel|dashboard|photo gallery|order tracking|donation form|reviews section";
const PROJECT = "e-?commerce (?:website|site|store|app)|online (?:store|shop)|portfolio (?:website|site)|landing page|one[- ]page (?:website|site)|web ?app|mobile app|android app|ios app|website|web ?site|(?<!on )site|logo|app|brochure|poster";
const AMOUNT = "(?:(?:₹|\\$|€|£|rs\\.?|inr|usd|eur|gbp|aed)\\s*)?\\d[\\d,]*(?:\\.\\d+)?\\s*(?:k|thousand|lakhs?|lac|hazaa?r)?\\b(?:\\s*(?:rupees|rs|inr|usd|dollars|euros|pounds|aed|dirhams))?";

const all = (re: string, s: string) => [...s.matchAll(new RegExp(re, "gi"))];

export function extractByRules(text: string): Candidate[] {
  const out: Candidate[] = [];
  const add = (field: Candidate["field"], value: string, quote = value) => out.push({ field, value: value.trim(), quote: quote.trim() });

  const project = all(`(?<![\\w-])(?:${PROJECT})(?![\\w-])`, text)[0];
  if (project) add("project_type", project[0]);

  // "home, about and contact pages" gives three pages that share one quote.
  for (const m of all(`(?<![\\w-])((?:${PAGE})(?:(?:\\s*,\\s*(?:and\\s+)?|\\s+and\\s+|\\s*&\\s*|\\s*/\\s*)(?:an?\\s+)?(?:${PAGE}))*)\\s+pages?\\b`, text)) {
    const names = all(`(?<![\\w-])(?:${PAGE})(?![\\w-])`, m[1]!);
    for (const n of names) {
      if (/^landing$/i.test(n[0]) && names.length === 1) continue;
      add("deliverable", names.length === 1 ? m[0] : `${n[0]} page`, m[0]);
    }
  }
  for (const m of all(`(?<![\\w-])(?:${ITEM})(?![\\w-])`, text)) {
    if (/^logo$/i.test(m[0]) && /\b(?:our|have (?:a|the)|existing|send|share|your)\b[^.!?\n]{0,25}$/i.test(text.slice(0, m.index))) continue;
    add("deliverable", m[0]);
  }
  for (const m of all(`(?<![\\w-])(?:${FEATURE})(?![\\w-])`, text)) add("feature", m[0]);

  for (const re of [
    "\\b(?:only|just)\\b[^.!?\\n]{0,60}?\\bpages?\\b", "\\bpages?\\s+only\\b", "\\bthat'?s all\\b", "\\bnothing else\\b",
    "\\b(?:\\d+|one|two|three|four|five|six|seven|eight|nine|ten)[- ]pages?\\b",
  ]) for (const m of all(re, text)) add("page_list", m[0]);

  const sentences = splitSentences(text);
  for (const s of sentences) {
    for (const d of s.matchAll(DATE_RE)) {
      if (d[0] === "24/7") continue;
      const clause = clauseOf(s, d.index);
      const material = /\b(?:send|share|provide|photos?|images?|pictures?|content|meeting|call|started|founded|since|opened)\b/i.test(clause);
      if (!material && /\b(?:launch|live|deadline|ready|need|want|deliver|delivery|finish|complete|by|before|due|tak)\b/i.test(clause)) add("launch_date", d[0]);
    }
    // Events and rough periods are passed on too. The date check then marks them Unclear.
    for (const m of all("\\b(?:by|before|around|in|within)\\s+(?:the\\s+)?(?:(?:end|middle|start|first week|last week)\\s+of\\s+(?:the\\s+)?)?(?:next\\s+)?(?:week|month|year|diwali|holi|eid|christmas|new year|summer|january|february|march|april|may|june|july|august|september|october|november|december|\\d+\\s+(?:days|weeks|months))\\b(?!\\s*\\d)", s)) {
      if (/\b(?:launch|live|deadline|ready|need|deliver|finish|complete|done)\b/i.test(clauseOf(s, m.index)) && !/\b(?:send|share)\b/i.test(clauseOf(s, m.index))) add("launch_date", m[0]);
    }
    for (const m of all(AMOUNT, s)) {
      const near = s.slice(Math.max(0, m.index - 45), m.index + m[0].length + 25);
      const money = /₹|\$|€|£|\brs\b|\binr\b|rupees|usd|dollars|aed|dirhams|euros|pounds/i.test(m[0]);
      const about = /\b(?:budget|pay|spend|price|cost|amount)\b/i.test(near);
      const selling = /\b(?:sell|sells|selling|sold|priced|worth|revenue|turnover|charge)\b/i.test(near);
      const isDate = [...s.matchAll(DATE_RE)].some((d) => m.index < d.index + d[0].length && m.index + m[0].length > d.index);
      if (isDate || selling || !about || (!money && !/\d\s*(?:k|thousand|lakhs?|lac|hazaa?r)\b|\d{4,}|\d,\d/i.test(m[0]))) continue;
      const lead = s.slice(0, m.index).match(/(?:up to|upto|max(?:imum)?(?: of)?|around|about|approx(?:imately)?\.?|roughly|~|maybe|₹|\$)\s*$/i)?.[0] ?? "";
      add("budget", lead + m[0]);
    }
    for (const clause of s.split(/(?<=,)\s+|\s+but\s+|\s+and\s+(?=(?:we|i|you|our)\b)/i)) {
      const who = /\b(?:hum|ham|aap|i|we|i'?ll|we'?ll|you|my|our team)\b/i.test(clause);
      const gives = /\b(?:send|share|provide|supply|give|write|take|have|ready|arrange|handle|hire|do|bhej|denge|likh|likhenge)\b/i.test(clause);
      if (!who || !gives || /\?\s*$/.test(clause)) continue;
      const q = clause.replace(/[,.!]+$/, "");
      if (/\b(?:photos?|images?|pictures?|pics|logo)\b/i.test(clause)) add("image_owner", q);
      if (/\b(?:text|content|copy|write|descriptions?)\b/i.test(clause)) add("text_owner", q);
      if (/\b(?:domain|hosting)\b/i.test(clause)) add("hosting", q);
    }
    const done = s.match(/\b(?:[^,.!?\n]{0,50}\b)?(?:done|finished|complete)\s+(?:when|once|if)\b[^.!?\n]+/i);
    if (done) add("done", done[0]);
    const approve = s.match(/\b(?:my|our|the)?\s*\w+(?:\s+\w+)?\s+(?:will|must|has to)\s+(?:approve|sign off)[^.!?\n]*/i);
    if (approve && !done) add("done", approve[0]);
    for (const m of all("\\b(?:in )?(?:our )?(?:brand )?colou?rs? (?:are|is|should be|:)\\s*[^.!?\\n,]+|\\b(?:look|design|style|site)?\\s*(?:similar to|just like|like)\\s+(?:\\w+\\.(?:com|in|org|co))\\b", s)) add("style", m[0]);
  }
  return out;
}

function splitSentences(text: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < text.length; ) {
    const s = sentenceAround(text, { start: i, end: Math.min(i + 1, text.length) });
    const end = Math.max(s.end, i + 1);
    const part = text.slice(i, end).replace(/^[\s.!?;]+/, "").trim();
    if (part.length > 1) out.push(part);
    i = end;
  }
  return out;
}

function clauseOf(s: string, at: number): string {
  let from = 0;
  for (const m of s.matchAll(/,\s+(?!\d{4})|\s+but\s+|\s+and\s+(?=(?:we|i|you)\b)/gi)) {
    if (m.index >= at) return s.slice(from, m.index);
    from = m.index + m[0].length;
  }
  return s.slice(from);
}
