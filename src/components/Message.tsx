"use client";
import type { Brief, Span } from "@/lib/types";

interface Mark { span: Span; id: string; cls: "confirmed" | "unclear" | "vague" }

function marksOf(brief: Brief, hidden: ReadonlySet<string>): Mark[] {
  const out: Mark[] = [];
  for (const i of brief.items) {
    if (!i.span || hidden.has(i.id)) continue;
    const cls = i.status === "confirmed" ? "confirmed" : "unclear";
    out.push({ span: i.span, id: i.id, cls });
    if (i.other) out.push({ span: i.other.span, id: i.id, cls });
  }
  for (const v of brief.vague) out.push({ span: v.span, id: "", cls: "vague" });
  return out;
}

/** The client's text, cut wherever a mark starts or ends. It is only ever rendered as text. */
export function Message({ text, brief, hidden, active, onPick }: {
  text: string; brief: Brief; hidden: ReadonlySet<string>; active: string | null; onPick: (id: string) => void;
}) {
  const marks = marksOf(brief, hidden);
  const cuts = [...new Set([0, text.length, ...marks.flatMap((m) => [m.span.start, m.span.end])])].sort((a, b) => a - b);
  return (
    <p className="message-text">
      {cuts.slice(0, -1).map((start, n) => {
        const end = cuts[n + 1]!;
        const here = marks.filter((m) => m.span.start <= start && m.span.end >= end);
        const part = text.slice(start, end);
        if (!here.length) return <span key={start}>{part}</span>;
        const cls = here.some((m) => m.cls === "unclear") ? "unclear" : here.some((m) => m.cls === "vague") ? "vague" : "confirmed";
        const on = active !== null && here.some((m) => m.id === active);
        const id = here.filter((m) => m.id).sort((a, b) => (a.span.end - a.span.start) - (b.span.end - b.span.start))[0]?.id;
        return (
          <mark key={start} className={`m-${cls}${on ? " is-active" : ""}`} data-ids={here.map((m) => m.id).join(" ")}
            onClick={id ? () => onPick(id) : undefined}>{part}</mark>
        );
      })}
    </p>
  );
}
