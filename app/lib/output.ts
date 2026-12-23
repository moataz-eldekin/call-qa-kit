/** The review as rows, for the print page, "Copy text", CSV and JSON. One place decides what a draft may show. */
import { clock, evidence, speaker } from "./lines";
import { DRAFT_LABEL, isFinal, NOT_FOUND_TEXT, STATUS_LABELS, total } from "./review";
import type { CallRecord, UrgentAnswer } from "./types";

export const URGENT_ANSWERS: Record<UrgentAnswer, string> = { told: "Someone was told", handed_off: "The call shows the hand-off", not_urgent: "Nothing urgent on this call" };

/**
 * One item, with two voices kept apart: what M1 suggested (and the lines it pointed at), and what the person answered.
 * "We did not find this in the call" is always about the suggestion, never about the person's answer.
 */
export type Row = {
  question: string;
  /** M1's suggestion in plain words, or why there is none. */
  suggested: string;
  /** Set when the suggestion is "not met", or when a part was not found. */
  missing: string;
  /** The lines that M1 pointed at, and the lines nearby. */
  found: string[];
  nearby: string[];
  /** The person's answer, or that there is none yet. */
  answer: string;
  confirmed: boolean;
  note: string;
  by: string;
};

const NOT_CONFIRMED = "Not confirmed by a person";
const NEEDS_PERSON = "Needs a person";

const line = (c: CallRecord, n: number) => {
  const e = evidence(c, n)!;
  return `${clock(e.start)} ${speaker(c, e)}${e.unclear ? " (speaker unclear)" : ""}: ${e.text}`;
};

export function reviewLabel(c: CallRecord): string {
  return isFinal(c) ? `Reviewed by ${c.finished!.by}` : DRAFT_LABEL;
}

export function rows(c: CallRecord): Row[] {
  const { decision: ud, finding: f } = c.urgent;
  const urgent: Row = {
    question: "Tell someone now: did the caller describe something urgent?",
    suggested: !f ? "None. Not checked for urgent symptoms" : !f.urgent ? "Nothing urgent" : f.handOff ? "Urgent words, and a hand-off" : "Urgent words, and no hand-off",
    missing: "",
    found: [...new Set([...(f?.lines ?? []), ...(f?.handOff ? f.handOffLines : [])])].map((n) => line(c, n)),
    nearby: [],
    answer: ud ? URGENT_ANSWERS[ud.answer] : f ? NOT_CONFIRMED : NEEDS_PERSON,
    confirmed: Boolean(ud),
    note: ud?.note ?? "",
    by: ud?.by ?? "",
  };
  return [
    urgent,
    ...c.items.map(({ decision: d, suggestion: s }, k): Row => {
      const item = c.checklist.items[k];
      const lost = s?.parts.map((p, i) => (p.found ? "" : item.met[i])).filter(Boolean) ?? [];
      return {
        question: item.question,
        suggested: s ? STATUS_LABELS[s.status] : "None",
        missing: s?.status === "not_met" ? NOT_FOUND_TEXT : s?.status === "partly" && lost.length ? `${NOT_FOUND_TEXT}: ${lost.join(". ")}` : "",
        found: (s?.lines ?? []).map((n) => line(c, n)),
        nearby: (s?.nearby ?? []).map((n) => line(c, n)),
        answer: d ? STATUS_LABELS[d.status] : s ? NOT_CONFIRMED : NEEDS_PERSON,
        confirmed: Boolean(d),
        note: d?.note ?? "",
        by: d?.by ?? "",
      };
    }),
  ];
}

export function totalText(c: CallRecord): string {
  const t = total(c);
  if (!t) return `${DRAFT_LABEL}. No total until a person confirms every item.`;
  const parts = [`${t.met} met`, `${t.partly} partly met`, `${t.notMet} not met`, `${t.na} did not apply`].join(", ");
  return t.of ? `${t.points} of ${t.of} points (${t.percent} percent). ${parts}.` : `No points: no item applied. ${parts}.`;
}

export function asText(c: CallRecord): string {
  const block = (r: Row) =>
    [
      r.question,
      `  The person's answer: ${r.answer}${r.by ? ` (${r.by})` : ""}`,
      ...(r.note ? [`  Note: ${r.note}`] : []),
      `  M1 suggested: ${r.suggested}`,
      ...(r.missing ? [`  - ${r.missing}`] : []),
      ...r.found.map((x) => `  - ${x}`),
      ...r.nearby.map((x) => `  - Nearby: ${x}`),
    ].join("\n");
  return [reviewLabel(c).toUpperCase(), c.title, `Checklist: ${c.checklist.name}`, totalText(c), "", ...rows(c).map(block), "", reviewLabel(c)].join("\n");
}

/** A cell that starts like a formula gets a quote mark in front, so a spreadsheet shows it as text. */
const cell = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;

export function asCsv(c: CallRecord): string {
  const label = reviewLabel(c);
  const head = ["Review", "Call", "Checklist", "Item", "The person's answer", "Confirmed by a person", "By", "Note", "M1 suggested", "Not found by M1", "Lines M1 pointed at", "Nearby lines"];
  const body = rows(c).map((r) => [label, c.title, c.checklist.name, r.question, r.answer, r.confirmed ? "Yes" : "No", r.by, r.note, r.suggested, r.missing, r.found.join(" | "), r.nearby.join(" | ")]);
  return [head, ...body, [label, c.title, c.checklist.name, "Total", totalText(c), isFinal(c) ? "Yes" : "No", c.finished?.by ?? "", "", "", "", "", ""]].map((r) => r.map(cell).join(",")).join("\r\n");
}

export function asJson(c: CallRecord) {
  return { review: reviewLabel(c), final: isFinal(c), title: c.title, checklist: c.checklist.name, added: c.createdAt, finished: c.finished ?? null, total: total(c) ?? null, rows: rows(c) };
}

export function fileName(c: CallRecord, ext: string): string {
  const slug = c.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) || "call";
  return `${isFinal(c) ? "review" : "DRAFT-not-reviewed"}-${slug}.${ext}`;
}
