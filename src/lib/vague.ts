import type { VagueFlag, VagueKind } from "./types";

/** The word list. Plain code checks it every time, so these terms are flagged even if the AI misses them. */
const LIST: [VagueKind, string, string[]][] = [
  ["style", "has no agreed meaning", [
    "modern", "clean", "professional", "professional-looking", "nice", "good looking", "good-looking", "beautiful", "attractive", "premium",
    "classy", "elegant", "stylish", "trendy", "cool", "sleek", "minimal", "minimalist", "eye-catching", "eye catching",
    "world-class", "world class", "unique", "fancy", "fresh", "pretty", "accha", "achha", "badhiya", "sundar",
  ]],
  ["date", "is not a date", [
    "asap", "a.s.a.p", "as soon as possible", "quickly", "quick", "soon", "urgent", "urgently", "immediately", "right away",
    "at the earliest", "earliest", "shortly", "jaldi", "jald", "no rush", "whenever", "in no time",
  ]],
  ["budget", "does not give an amount", [
    "cheap", "affordable", "low budget", "low cost", "low-cost", "reasonable", "reasonable price", "tight budget", "small budget", "best price",
    "budget-friendly", "economical", "not too expensive", "sasta", "kam budget",
  ]],
  ["scope", "does not say how much is included", [
    "etc", "and so on", "and stuff", "some pages", "few pages", "a few", "several", "a couple of", "basic", "simple", "standard", "usual",
    "the usual", "normal", "small", "everything", "all the features", "full-featured", "complete solution", "other things", "and more", "wagairah", "vagera",
  ]],
  ["other", "cannot be checked as written", [
    "fast", "user-friendly", "user friendly", "easy to use", "seamless", "smooth", "robust", "scalable", "powerful", "high quality",
    "high-quality", "seo friendly", "seo-friendly", "the best", "best",
  ]],
  ["hedge", "is an estimate or not decided", [
    "around", "about", "approx", "approximately", "roughly", "maybe", "perhaps", "possibly", "probably", "might", "not sure",
    "or so", "if possible", "ideally", "hopefully", "tentative", "tentatively", "flexible", "negotiable", "shayad", "lagbhag",
    "something like", "kind of", "tbd", "would be nice", "nice to have", "thinking of", "thinking about", "later on",
  ]],
];

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+");
const TERMS = LIST.flatMap(([kind, reason, words]) => words.map((w) => ({ kind, reason, w })))
  .sort((a, b) => b.w.length - a.w.length)
  .map((t) => ({ ...t, re: new RegExp(`(?<![\\p{L}\\p{N}])${esc(t.w)}(?![\\p{L}\\p{N}])`, "giu") }));

/** Words on the list that are harmless in these settings. */
function harmless(term: string, text: string, start: number, end: number): boolean {
  const before = text.slice(Math.max(0, start - 14), start).toLowerCase();
  const after = text.slice(end, end + 16).toLowerCase();
  if (term === "about") {
    // "about 25k" and "about ten" estimate. "About page" and "tell people about us" do not.
    return !/^\s*(?:rs\.?|inr|usd|₹|\$|€|£|\d|a\s|an\s|one|two|three|four|five|six|seven|eight|ten)/.test(after);
  }
  if (term === "around") return !/^\s*(?:rs\.?|inr|usd|₹|\$|€|£|\d|the\s+\d|mid|end|early|late|diwali|christmas|new year|one|two|three|four|five|ten|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/.test(after);
  if (term === "small") return !/^\s+(?:website|site|app|project|page|store|shop\s+site)/.test(after);
  if (term === "fresh") return !/^\s+(?:look|design|feel|style)/.test(after);
  if (term === "cool" || term === "pretty") return /^\s*[,.!]/.test(after) && !/look|design|site/.test(before);
  if (term === "best") return /^\s+(?:regards|wishes)/.test(after) || /^\s*,?\s*\n/.test(after);
  if (term === "clean") return /^\s+(?:up|water|energy)/.test(after);
  return false;
}

export function findVague(text: string): VagueFlag[] {
  const out: VagueFlag[] = [];
  for (const t of TERMS) {
    for (const m of text.matchAll(t.re)) {
      const start = m.index, end = start + m[0].length;
      if (out.some((o) => start < o.span.end && end > o.span.start)) continue;
      if (harmless(t.w, text, start, end)) continue;
      out.push({ term: m[0], reason: t.reason, kind: t.kind, by: "list", span: { start, end } });
    }
  }
  // "~25k"
  for (const m of text.matchAll(/~\s*(?=[₹$€£\d])/g)) {
    out.push({ term: "~", reason: "is an estimate or not decided", kind: "hedge", by: "list", span: { start: m.index, end: m.index + 1 } });
  }
  return out.sort((a, b) => a.span.start - b.span.start);
}
