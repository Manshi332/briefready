import type { FieldKey } from "./types";

export interface FieldDef {
  key: FieldKey;
  label: string;
  multi?: boolean;
  /** Lower rank = asked earlier. Ranked by effect on scope, date and cost. */
  rank: number;
  guide: string;
}

export const FIELDS: FieldDef[] = [
  { key: "project_type", label: "What is being built", rank: 0, guide: "The kind of thing requested, such as website, online store, app or logo." },
  { key: "deliverable", label: "Deliverable", multi: true, rank: 3.5, guide: "One page or item to hand over, such as menu page. One entry each." },
  { key: "feature", label: "Feature", multi: true, rank: 3.6, guide: "One thing the product must do, such as contact form or online payment. One entry each." },
  { key: "page_list", label: "Complete list of pages or items", rank: 1, guide: "Only if the client says the list is complete or gives a total, such as 'only these two pages' or '5 pages'." },
  { key: "launch_date", label: "Launch date", rank: 2, guide: "When the finished work must be live or delivered. Not the date for sending photos or text." },
  { key: "budget", label: "Budget", rank: 3, guide: "The amount the client will pay." },
  { key: "text_owner", label: "Who writes the text", rank: 4, guide: "Who supplies the written content." },
  { key: "image_owner", label: "Who supplies photos", rank: 6, guide: "Who supplies photos, images or the logo, and by when." },
  { key: "done", label: "Definition of done", rank: 5, guide: "What must be true for the client to call the project finished, or who approves it." },
  { key: "style", label: "Look and style", rank: 7, guide: "Colours, reference sites or other visual direction." },
  { key: "hosting", label: "Domain and hosting", rank: 8, guide: "Whether a domain or hosting exists, or who arranges it." },
];

export const FIELD = Object.fromEntries(FIELDS.map((f) => [f.key, f])) as Record<FieldKey, FieldDef>;
export const isFieldKey = (k: unknown): k is FieldKey => typeof k === "string" && k in FIELD;
export const TBC = "To be confirmed";
export const MAX_TEXT = 4000;
export const MIN_TEXT = 3;
