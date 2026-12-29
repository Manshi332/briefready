import type { Span } from "./types";

const PUNCT: Record<string, string> = {
  "\u2018": "'", "\u2019": "'", "\u201A": "'", "\u201B": "'", "\u2032": "'", "`": "'",
  "\u201C": '"', "\u201D": '"', "\u201E": '"', "\u2033": '"',
  "\u2010": "-", "\u2011": "-", "\u2012": "-", "\u2013": "-", "\u2014": "-", "\u2212": "-",
};
const ZERO_WIDTH = /[\u200B-\u200D\u2060\uFEFF\u00AD]/;
const WORD = /[\p{L}\p{N}\p{M}]/u;

/** Standardises spacing, case and punctuation marks, keeping a map back to the original positions. */
export function normalise(input: string): { text: string; map: number[] } {
  let text = "";
  const map: number[] = [];
  let i = 0;
  for (const ch of input) {
    const at = i;
    i += ch.length;
    if (ZERO_WIDTH.test(ch)) continue;
    if (/\s/.test(ch)) {
      if (text === "" || text.endsWith(" ")) continue;
      text += " ";
      map.push(at);
      continue;
    }
    const out = (PUNCT[ch] ?? ch.normalize("NFKC")).toLowerCase();
    for (let k = 0; k < out.length; k++) { text += out[k]; map.push(at); }
  }
  return { text, map };
}

export const clean = (s: string) => normalise(s).text.trim();

/** Every place where the quote appears in the text as whole words. Empty when it does not appear. */
export function findQuote(source: string, quote: string): Span[] {
  const needle = clean(quote).replace(/^["'.,;:!?\s]+|["'.,;:!?\s]+$/g, "");
  if (needle.length < 2 || !WORD.test(needle)) return [];
  const { text, map } = normalise(source);
  const spans: Span[] = [];
  for (let at = text.indexOf(needle); at !== -1; at = text.indexOf(needle, at + 1)) {
    const end = at + needle.length;
    const before = text.slice(Math.max(0, at - 2), at);
    const after = text.slice(end, end + 2);
    if (WORD.test(needle[0]!) && WORD.test(before.slice(-1))) continue;
    if (WORD.test(needle.at(-1)!) && WORD.test(after[0] ?? "")) continue;
    // "25" must not match inside "25,000" or "2.25".
    if (/\d$/.test(needle) && /^[.,]\d/.test(after)) continue;
    if (/^\d/.test(needle) && /\d[.,]$/.test(before)) continue;
    const last = map[end - 1]!;
    spans.push({ start: map[at]!, end: last + String.fromCodePoint(source.codePointAt(last)!).length });
  }
  return spans;
}

/** The sentence around a span. "Rs. 500" and "2.5" do not end a sentence. */
export function sentenceAround(source: string, span: Span): Span {
  const isEnd = (i: number) => {
    const c = source[i]!;
    if (c === "\n" || c === "!" || c === "?" || c === ";") return true;
    if (c !== ".") return false;
    return /^(\s|$)/.test(source.slice(i + 1, i + 2)) && !/\b(rs|no|approx|e\.g|i\.e)$/i.test(source.slice(Math.max(0, i - 6), i));
  };
  let start = span.start;
  while (start > 0 && !isEnd(start - 1)) start--;
  let end = span.end;
  while (end < source.length && !isEnd(end)) end++;
  return { start, end };
}
