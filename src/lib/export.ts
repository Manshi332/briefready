import { FIELD, TBC } from "./fields";
import type { Brief, UserItem, UserValues } from "./types";
import type { Question } from "./questions";

export const questionsText = (qs: Question[]) => qs.map((q, n) => `${n + 1}. ${q.text}`).join("\n");

/** Plain-text brief. Unresolved fields always read "To be confirmed". */
export function briefText(brief: Brief, user: UserValues, removed: ReadonlySet<string>, added: UserItem[], qs: Question[]): string {
  const live = brief.items.filter((i) => !removed.has(i.id));
  const lines = ["PROJECT BRIEF", ""];
  for (const i of live) {
    const own = user[i.id];
    const name = FIELD[i.field].label;
    if (own) lines.push(`${name}: ${own} [Added by me, not in the client's message]`);
    else if (i.status === "confirmed") lines.push(`${name}: ${i.value} [Client wrote: "${i.quote}"]`);
    else {
      const why = i.quote ? `Client wrote: "${i.quote}"${i.other ? ` and "${i.other.quote}"` : ""}. ${i.reason}` : i.reason;
      lines.push(`${name}: ${TBC} [${why}]`);
    }
  }
  for (const a of added) lines.push(`${FIELD[a.field].label}: ${a.value} [Added by me, not in the client's message]`);
  const list = checklist(brief, user, removed);
  lines.push("", "DELIVERABLES CHECKLIST (confirmed by the client's message)");
  lines.push(...(list.length ? list.map((i) => `[ ] ${i.value}`) : ["Nothing confirmed yet"]));
  if (qs.length) lines.push("", "QUESTIONS FOR THE CLIENT", questionsText(qs));
  return lines.join("\n");
}

/** Only confirmed deliverables and features that the user has not overwritten. */
export const checklist = (brief: Brief, user: UserValues, removed: ReadonlySet<string>) =>
  brief.items.filter((i) => FIELD[i.field].multi && i.status === "confirmed" && !user[i.id] && !removed.has(i.id));
