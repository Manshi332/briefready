import { FIELD } from "./fields";
import type { Brief, Item, UserValues } from "./types";

export interface Question { id: string; text: string; rank: number }
export const MAX_QUESTIONS = 5;

const q = (s: string | null | undefined) => `"${(s ?? "").replace(/\s+/g, " ").trim()}"`;
const list = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
const lower = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0]!.toLowerCase() + s.slice(1) : s);

/** "Apart from the menu page" reads well. "Apart from the guests can reserve a table" does not. */
const NOUN = /\b(?:pages?|forms?|systems?|payments?|booking|ordering|gateway|cart|checkout|login|gallery|logo|cards?|brochure|flyers?|posters?|banners?|panel|dashboard|button|chat|maps?|search|tracking|newsletter|blog)$/i;

function ask(i: Item, known: string[]): string {
  if (i.other) return `You mentioned both ${q(i.quote)} and ${q(i.other.quote)}. Which one is right?`;
  const said = i.status === "unclear" && i.quote ? `You wrote ${q(i.quote)}. ` : "";
  switch (i.field) {
    case "project_type": return `${said}What would you like built: a website, an app, a design or something else?`;
    case "deliverable": case "feature": return i.status === "missing" ? "What should visitors be able to do, for example contact you, book or pay?" : `${said}Should this be included in the project?`;
    case "page_list":
      if (/total is given/.test(i.reason)) return `${said}What should each page be?`;
      if (known.length && !known.slice(0, 4).every((k) => NOUN.test(k) && k.split(" ").length <= 4))
        return `So far I have noted: ${known.slice(0, 4).map(lower).join("; ")}. Which other pages or items do you need?`;
      return known.length ? `Apart from the ${list(known.slice(0, 4).map(lower))}, which pages or items do you need?` : `${said}Which pages or items do you need? Please list them all.`;
    case "launch_date": return `${said}What date must it be live, and is that date fixed?`;
    case "budget": return `${said}What is the exact budget and currency, and what is the most you could spend?`;
    case "text_owner": return `${said}Who will write the text?`;
    case "image_owner": return `${said}Who will supply the photos or images, and by when?`;
    case "done": return `${said}What must be working for you to call the project finished, and who approves it?`;
    case "style": return `${said}Can you share two or three examples whose look you like?`;
    case "hosting": return `${said}Do you already have a domain name and hosting?`;
  }
}

/** Open points only, ranked by effect on scope, date and cost, at most five. */
export function questionsFor(brief: Brief, user: UserValues = {}, removed: ReadonlySet<string> = new Set()): Question[] {
  const live = brief.items.filter((i) => !removed.has(i.id));
  const known = live.filter((i) => FIELD[i.field].multi && i.status === "confirmed").map((i) => i.value!);
  return live
    .filter((i) => i.status !== "confirmed" && !user[i.id])
    .map((i) => ({ id: i.id, rank: FIELD[i.field].rank, text: ask(i, known) }))
    .sort((a, b) => a.rank - b.rank)
    .slice(0, MAX_QUESTIONS);
}
