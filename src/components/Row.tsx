"use client";
import { useEffect, useRef, useState } from "react";
import { FIELD, TBC } from "@/lib/fields";
import type { Item } from "@/lib/types";

export const SYMBOL = { confirmed: "✓", unclear: "?", missing: "–", added: "+" } as const;
export const LABEL = { confirmed: "Confirmed", unclear: "Unclear", missing: "Missing", added: "Added by you" } as const;

export function Row({ item, own, active, onShow, onSave, onClear, onRemove }: {
  item: Item; own?: string; active: boolean;
  onShow: () => void; onSave: (v: string) => void; onClear: () => void; onRemove: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (editing) input.current?.focus(); }, [editing]);

  const kind = own ? "added" : item.status;
  const label = FIELD[item.field].label;
  const close = () => { setEditing(false); setTimeout(() => editButton.current?.focus(), 0); };
  const save = (e: React.FormEvent) => { e.preventDefault(); const v = draft.trim(); if (v) onSave(v); close(); };

  return (
    <li className={`row row-${kind}${active ? " is-active" : ""}`} id={`row-${item.id}`} data-field={item.field} data-status={kind}>
      <span className={`tag tag-${kind}`}><span aria-hidden="true">{SYMBOL[kind]}</span> {LABEL[kind]}</span>
      <div className="row-main">
        <h4>{label}</h4>
        {editing ? (
          <form className="edit" onSubmit={save}>
            <label htmlFor={`edit-${item.id}`} className="sr">{`Your value for ${label}`}</label>
            <input ref={input} id={`edit-${item.id}`} value={draft} maxLength={200} onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Escape") close(); }} />
            <button type="submit" className="btn small">Save</button>
            <button type="button" className="link" onClick={close}>Cancel</button>
          </form>
        ) : (
          <p className={own || item.value ? "value" : "value tbc"}>{own ?? item.value ?? TBC}</p>
        )}
        {item.quote && (
          <p className="evidence">
            <button type="button" className="quote" onClick={onShow} aria-label={`Show in message: ${item.quote}`}>“{item.quote}”</button>
            {item.other && <> and <q className="quote-second">{item.other.quote}</q></>}
          </p>
        )}
        {(item.status !== "confirmed" || own) && (
          <p className="reason">{own ? "These are your words, not the client's." : `${item.reason}.`}</p>
        )}
      </div>
      {!editing && (
        <div className="row-actions">
          <button ref={editButton} type="button" className="link" aria-label={`${item.value || own ? "Edit" : "Add"} ${label}`}
            onClick={() => { setDraft(own ?? item.value ?? ""); setEditing(true); }}>{item.value || own ? "Edit" : "Add"}</button>
          {own ? <button type="button" className="link" aria-label={`Undo your change to ${label}`} onClick={onClear}>Undo</button>
            : <button type="button" className="link" aria-label={`Remove ${label}`} onClick={onRemove}>Remove</button>}
        </div>
      )}
    </li>
  );
}
