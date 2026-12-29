export type Status = "confirmed" | "unclear" | "missing";

export type FieldKey =
  | "project_type" | "deliverable" | "feature" | "page_list" | "launch_date" | "budget"
  | "text_owner" | "image_owner" | "style" | "done" | "hosting";

/** What an extractor (AI or word patterns) suggests. It carries no label: only code sets labels. */
export interface Candidate { field: FieldKey; value: string; quote: string }

export interface Span { start: number; end: number }

export interface Item {
  id: string;
  field: FieldKey;
  status: Status;
  /** Only ever set when status is "confirmed". */
  value: string | null;
  /** Exact slice of the client's text, never the extractor's version of it. */
  quote: string | null;
  span: Span | null;
  /** Second quote when the client gives two different answers. */
  other?: { quote: string; span: Span };
  reason: string;
}

export interface VagueFlag { term: string; reason: string; span: Span; kind: VagueKind; by: "list" | "ai" }
export type VagueKind = "style" | "date" | "budget" | "scope" | "hedge" | "other";

export interface Discarded { field: FieldKey; value: string; quote: string; reason: string }

export interface Brief {
  mode: "ai" | "rules";
  items: Item[];
  vague: VagueFlag[];
  discarded: Discarded[];
  /** True when the message contains text that looks like instructions to an AI. */
  suspicious: boolean;
}

/** Facts typed by the user, keyed by item id. Always kept apart from the client's words. */
export type UserValues = Record<string, string>;
export interface UserItem { id: string; field: "deliverable" | "feature"; value: string }
