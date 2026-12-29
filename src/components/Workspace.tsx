"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { buildBrief } from "@/lib/engine";
import { briefText, checklist, questionsText } from "@/lib/export";
import { FIELD, MAX_TEXT, MIN_TEXT } from "@/lib/fields";
import { questionsFor } from "@/lib/questions";
import { extractByRules } from "@/lib/rules-extract";
import { SAMPLES } from "@/lib/samples";
import type { Brief, UserItem, UserValues } from "@/lib/types";
import { Message } from "./Message";
import { Row } from "./Row";

const FALLBACK: Record<string, string> = {
  no_key: "The AI step is not set up on this site, so word patterns were used. More points may be left open.",
  limit: "The AI has reached its usage limit, so word patterns were used. More points may be left open.",
  busy: "Too many requests in one minute, so word patterns were used. Wait a minute to use the AI again.",
  other: "The AI did not respond, so word patterns were used. More points may be left open.",
};
const NONE: ReadonlySet<string> = new Set();

export function Workspace() {
  const [text, setText] = useState("");
  const [useAi, setUseAi] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [result, setResult] = useState<{ text: string; brief: Brief } | null>(null);
  const [user, setUser] = useState<UserValues>({});
  const [removed, setRemoved] = useState<ReadonlySet<string>>(NONE);
  const [added, setAdded] = useState<UserItem[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [manual, setManual] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  useEffect(() => { if (result) heading.current?.focus(); }, [result]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (text.trim().length < MIN_TEXT) { setError("Paste the client's message first."); box.current?.focus(); return; }
    if (text.length > MAX_TEXT) { setError(`Shorten the message to ${MAX_TEXT.toLocaleString("en-IN")} characters.`); box.current?.focus(); return; }
    setError(""); setNotice(""); setBusy(true);
    const local = () => buildBrief(text, extractByRules(text), "rules");
    let brief: Brief;
    if (!useAi) brief = local();
    else {
      try {
        const res = await fetch("/api/brief", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }), signal: AbortSignal.timeout(28_000) });
        if (!res.ok) throw new Error("server");
        const body = (await res.json()) as { brief: Brief; fallback?: string };
        brief = body.brief;
        if (body.fallback) setNotice(FALLBACK[body.fallback] ?? FALLBACK.other!);
      } catch {
        brief = local();
        setNotice(FALLBACK.other!);
      }
    }
    setUser({}); setRemoved(NONE); setAdded([]); setActive(null); setStatus(""); setManual("");
    setResult({ text, brief });
    setBusy(false);
  }

  const questions = useMemo(() => (result ? questionsFor(result.brief, user, removed) : []), [result, user, removed]);

  function show(id: string) {
    setActive(id);
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.querySelector(`mark[data-ids~="${id}"]`)?.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" });
  }
  function pick(id: string) {
    setActive(id);
    document.getElementById(`row-${id}`)?.scrollIntoView({ block: "nearest" });
  }
  async function copy(what: string, value: string) {
    setManual("");
    try { await navigator.clipboard.writeText(value); setStatus(`${what} copied`); }
    catch { setStatus("Copying was blocked. Select the text below and copy it."); setManual(value); }
  }

  if (!result) {
    return (
      <main className="start">
        <header>
          <p className="brand">BriefReady</p>
          <h1>See what your client actually said</h1>
          <p className="lede">Paste a client&apos;s request before you quote. You get a brief that separates what is confirmed, unclear and missing, and up to five questions to send back.</p>
        </header>
        <form onSubmit={create} className="paste">
          <label htmlFor="request">Client&apos;s message</label>
          <textarea ref={box} id="request" value={text} onChange={(e) => { setText(e.target.value); setError(""); }} rows={7} aria-describedby="privacy count" aria-invalid={error ? true : undefined}
            placeholder="Paste the email or chat message here" />
          <div className="under">
            <p className="samples">Try an invented one: {SAMPLES.map((s) => (
              <button key={s.name} type="button" className="link" onClick={() => { setText(s.text); setError(""); }}>{s.name}</button>
            ))}</p>
            <p id="count" className={text.length > MAX_TEXT ? "count over" : "count"}>{text.length.toLocaleString("en-IN")} of {MAX_TEXT.toLocaleString("en-IN")}</p>
          </div>
          <p role="alert" className="error">{error}</p>
          <label className="check"><input type="checkbox" checked={useAi} onChange={(e) => setUseAi(e.target.checked)} /> Use AI to read the message</label>
          <p id="privacy" className="privacy">{useAi
            ? "Your text is sent to an AI provider, Groq, to create this brief. BriefReady does not save it. Remove names, phone numbers and confidential details you do not need to share."
            : "Your text stays in this browser. Only common phrasings are recognised, so more points will be left open."}</p>
          <button type="submit" className="btn" disabled={busy}>{busy ? "Reading the message…" : "Create brief"}</button>
        </form>
      </main>
    );
  }

  const { brief } = result;
  const visible = brief.items.filter((i) => !removed.has(i.id));
  const groups = (["confirmed", "unclear", "missing"] as const).map((s) => ({ s, items: visible.filter((i) => i.status === s) }));
  const count = (s: string) => visible.filter((i) => i.status === s && !user[i.id]).length;
  const ticks = checklist(brief, user, removed);

  return (
    <main className="review">
      <header className="bar">
        <p className="brand">BriefReady</p>
        <button type="button" className="link" onClick={() => { setResult(null); setNotice(""); }}>Change the message</button>
      </header>

      <section className="message" aria-labelledby="msg-h">
        <h2 id="msg-h">Client&apos;s message</h2>
        <Message text={result.text} brief={brief} hidden={removed} active={active} onPick={pick} />
        <p className="key"><mark className="m-confirmed">Confirmed</mark> <mark className="m-unclear">Unclear</mark> <mark className="m-vague">Vague word</mark></p>
        <p className="note">Text in this typeface is always the client&apos;s own wording.</p>
      </section>

      <div className="brief">
        <h1 ref={heading} tabIndex={-1}>{count("confirmed")} confirmed, {count("unclear")} unclear, {count("missing")} missing</h1>
        {notice && <p className="alert" role="status">{notice}</p>}
        {brief.suspicious && <p className="alert">This message contains text that looks like instructions to an AI. It cannot set any label, but read the quotes with care.</p>}
        <p className="note">{brief.mode === "ai" && "Read by AI, labelled by code. "}Confirmed means the client wrote it. Check each quote before you rely on it.</p>
        {questions.length > 0 && <a className="jump" href="#q-h">Go to the {questions.length === 1 ? "question" : `${questions.length} questions`} to send</a>}

        {groups.map(({ s, items }) => items.length > 0 && (
          <section key={s} aria-labelledby={`g-${s}`}>
            <h3 id={`g-${s}`}>{{ confirmed: "The client stated", unclear: "Mentioned, but not settled", missing: "Not mentioned" }[s]}</h3>
            <ul className="rows">
              {items.map((i) => (
                <Row key={i.id} item={i} own={user[i.id]} active={active === i.id} onShow={() => show(i.id)}
                  onSave={(v) => { if (v !== i.value) { setUser({ ...user, [i.id]: v }); setStatus("Saved as added by you"); } }}
                  onClear={() => { const { [i.id]: _, ...rest } = user; setUser(rest); }}
                  onRemove={() => { setRemoved(new Set([...removed, i.id])); setStatus(`${FIELD[i.field].label} removed`); heading.current?.focus({ preventScroll: true }); }} />
              ))}
            </ul>
          </section>
        ))}
        {removed.size > 0 && <p><button type="button" className="link" onClick={() => setRemoved(NONE)}>Restore {removed.size} removed</button></p>}

        <AddItem added={added} onAdd={(a) => setAdded([...added, a])} onDrop={(id) => setAdded(added.filter((a) => a.id !== id))} />

        {brief.discarded.length > 0 && (
          <details className="discarded">
            <summary>{brief.discarded.length} suggestion{brief.discarded.length > 1 ? "s" : ""} rejected by the checks</summary>
            <ul>{brief.discarded.map((d, n) => <li key={n}><b>{FIELD[d.field].label}: {d.value}</b>. {d.reason}.</li>)}</ul>
          </details>
        )}
      </div>

      <section className="send" aria-labelledby="q-h">
        <div>
          <h2 id="q-h">Questions to send</h2>
          {questions.length ? <ol>{questions.map((q) => <li key={q.id}>{q.text}</li>)}</ol> : <p>Nothing is left to ask.</p>}
          {questions.length > 0 && <button type="button" className="btn" onClick={() => copy("Questions", questionsText(questions))}>Copy questions</button>}
        </div>
        <div>
          <h2>Deliverables checklist</h2>
          {ticks.length ? <ul className="ticks">{ticks.map((i) => <li key={i.id}><label><input type="checkbox" /> {i.value}</label></li>)}</ul> : <p>Nothing is confirmed yet.</p>}
          <p className="note">Only items the client confirmed appear here.</p>
          <button type="button" className="btn second" onClick={() => copy("Brief", briefText(brief, user, removed, added, questions))}>Copy brief</button>
        </div>
        <p className="status" role="status">{status}</p>
        {manual && <textarea className="manual" readOnly value={manual} rows={8} aria-label="Text to copy" onFocus={(e) => e.target.select()} />}
      </section>
    </main>
  );
}

function AddItem({ added, onAdd, onDrop }: { added: UserItem[]; onAdd: (a: UserItem) => void; onDrop: (id: string) => void }) {
  const [value, setValue] = useState("");
  return (
    <section className="add" aria-labelledby="add-h">
      <h3 id="add-h">Added by you</h3>
      {added.length > 0 && <ul className="rows">{added.map((a) => (
        <li key={a.id} className="row row-added" data-status="added">
          <span className="tag tag-added"><span aria-hidden="true">+</span> Added by you</span>
          <div className="row-main"><p className="value">{a.value}</p></div>
          <div className="row-actions"><button type="button" className="link" aria-label={`Remove ${a.value}`} onClick={() => onDrop(a.id)}>Remove</button></div>
        </li>))}</ul>}
      <form className="edit" onSubmit={(e) => { e.preventDefault(); const v = value.trim(); if (v) { onAdd({ id: `u-${Date.now()}`, field: "deliverable", value: v }); setValue(""); } }}>
        <label htmlFor="add">Another deliverable</label>
        <input id="add" value={value} maxLength={200} onChange={(e) => setValue(e.target.value)} />
        <button className="btn small second" type="submit">Add</button>
      </form>
    </section>
  );
}
