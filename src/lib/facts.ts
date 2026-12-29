const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const M = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const SCALE: Record<string, number> = { k: 1e3, thousand: 1e3, hazar: 1e3, hazaar: 1e3, lakh: 1e5, lac: 1e5, crore: 1e7, million: 1e6 };
const CURRENCY: [string, RegExp][] = [
  ["inr", /₹|\brs\b\.?|\binr\b|\brupees?\b|\brupaye\b/i],
  ["usd", /\$|\busd\b|\bdollars?\b/i],
  ["eur", /€|\beur\b|\beuros?\b/i],
  ["gbp", /£|\bgbp\b|\bpounds?\b/i],
  ["aed", /\baed\b|\bdirhams?\b/i],
];
const NUM = /(\d[\d,]*(?:\.\d+)?)\s*(k|thousand|hazaa?r|lakh|lac|crore|million)?s?(?![\p{L}\d])|(\d[\d,]*)(?:st|nd|rd|th)\b/giu;

export const numberWord = (w: string) => WORDS.indexOf(w.toLowerCase());

export function numbers(s: string): number[] {
  const out: number[] = [];
  for (const m of s.matchAll(NUM)) {
    const n = Number((m[1] ?? m[3])!.replace(/,/g, ""));
    out.push(n * (m[2] ? SCALE[m[2].toLowerCase()] ?? 1 : 1));
  }
  for (const m of s.matchAll(/\b[a-z]+\b/gi)) { const n = numberWord(m[0]); if (n > 0) out.push(n); }
  return out;
}

export function currencies(s: string): string[] {
  return CURRENCY.filter(([, re]) => re.test(s)).map(([c]) => c);
}

function months(s: string): string[] {
  const out: string[] = [];
  for (const m of s.matchAll(new RegExp(`\\b(${M})\\b`, "gi"))) {
    const w = m[0].toLowerCase();
    // "may" and "march" are also ordinary words.
    if (/^(may|mar|march)$/.test(w)) {
      const near = s.slice(Math.max(0, m.index - 8), m.index) + "|" + s.slice(m.index + w.length, m.index + w.length + 4);
      if (!/\d(?:st|nd|rd|th)?\s*(?:of\s*)?\||\|\s*\d|\b(?:in|by|of|end|mid)\s*\|/i.test(near)) continue;
    }
    out.push(MONTHS.find((x) => w.startsWith(x))!);
  }
  return out;
}

const DAYS = /\b(mon|tues|wednes|thurs|fri|satur|sun)day\b/gi;

/** Every number, month, weekday and currency in a string, in a comparable form. "25k" equals "25,000". */
export function facts(s: string): Set<string> {
  return new Set([
    ...numbers(s).map((n) => `n:${n}`),
    ...months(s).map((m) => `m:${m}`),
    ...[...s.matchAll(DAYS)].map((d) => `d:${d[0].toLowerCase()}`),
    ...currencies(s).map((c) => `c:${c}`),
  ]);
}

/** Facts in the value that the quote does not contain. */
export function unsupportedFacts(value: string, quote: string): string[] {
  const q = facts(quote);
  return [...facts(value)].filter((f) => !q.has(f));
}

export const DATE_RE = new RegExp(
  `\\b\\d{1,2}(?:st|nd|rd|th)?(?:\\s+of)?[\\s-]+(?:${M})\\b(?:,?\\s+\\d{4})?|\\b(?:${M})\\s+\\d{1,2}(?:st|nd|rd|th)?\\b(?!\\d)(?:,?\\s+\\d{4})?|\\b\\d{4}-\\d{2}-\\d{2}\\b|\\b\\d{1,2}/\\d{1,2}(?:/\\d{2,4})?\\b|\\b\\d{1,2}\\.\\d{1,2}\\.\\d{2,4}\\b`, "gi");

export type DateCheck = "ok" | "ambiguous" | "none";
/** Is there a calendar day in the text? 05/06 could be 5 June or 6 May, so it is ambiguous. */
export function checkDate(s: string): DateCheck {
  let result: DateCheck = "none";
  for (const [d] of s.matchAll(DATE_RE)) {
    if (d === "24/7") continue;
    const n = d.match(/^(\d{1,2})[/.](\d{1,2})/);
    if (n) {
      const a = Number(n[1]), b = Number(n[2]);
      if (!a || !b || (a > 12 && b > 12) || a > 31 || b > 31) continue;
      if (a <= 12 && b <= 12 && a !== b) { if (result === "none") result = "ambiguous"; continue; }
      result = "ok";
    } else {
      const day = d.match(/\d{4}-\d{2}-(\d{2})/)?.[1] ?? d.match(/\b\d{1,2}(?!\d)/)?.[0];
      if (Number(day) >= 1 && Number(day) <= 31) result = "ok";
    }
  }
  return result;
}
