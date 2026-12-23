/** The review as rows, for the print page, "Copy text", CSV and JSON. One place decides what a draft may show. */
import { clock, evidence, WHO_LABELS } from "./lines";
import { DRAFT_LABEL, isFinal, NOT_FOUND_TEXT, STATUS_LABELS, total } from "./review";
import type { CallRecord, UrgentAnswer } from "./types";

export const URGENT_ANSWERS: Record<UrgentAnswer, string> = { told: "Someone was told", handed_off: "The call shows the hand-off", not_urgent: "Nothing urgent on this call" };

export type Row = { question: string; result: string; confirmed: boolean; shown: string[]; note: string; by: string };

const line = (c: CallRecord, n: number) => {
  const e = evidence(c, n)!;
  return `${clock(e.start)} ${WHO_LABELS[e.who]}${e.unclear ? " (speaker unclear)" : ""}: ${e.text}`;
};

export function reviewLabel(c: CallRecord): string {
  return isFinal(c) ? `Reviewed by ${c.finished!.by}` : DRAFT_LABEL;
}

export function rows(c: CallRecord): Row[] {
  const u = c.urgent;
  const urgent: Row = {
    question: "Tell someone now: did the caller describe something urgent?",
    result: u.decision ? URGENT_ANSWERS[u.decision.answer] : u.finding ? (u.finding.urgent ? (u.finding.handOff ? "Not confirmed. M1 found urgent words and a hand-off" : "Not confirmed. M1 found urgent words and no hand-off") : "Not confirmed. M1 found nothing urgent") : "Needs a person",
    confirmed: Boolean(u.decision),
    shown: [...new Set([...(u.finding?.lines ?? []), ...(u.finding?.handOffLines ?? [])])].map((n) => line(c, n)),
    note: u.decision?.note ?? "",
    by: u.decision?.by ?? "",
  };
  return [
    urgent,
    ...c.items.map((i, k): Row => {
      const status = i.decision?.status ?? i.suggestion?.status;
      const s = i.suggestion;
      return {
        question: c.checklist.items[k].question,
        result: i.decision ? STATUS_LABELS[i.decision.status] : s ? `Not confirmed. M1 suggests: ${STATUS_LABELS[s.status]}` : "Needs a person",
        confirmed: Boolean(i.decision),
        shown: [...(status === "not_met" ? [NOT_FOUND_TEXT] : []), ...(s?.lines ?? []).map((n) => line(c, n)), ...(s?.nearby ?? []).map((n) => `Nearby: ${line(c, n)}`)],
        note: i.decision?.note ?? "",
        by: i.decision?.by ?? "",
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
  const body = rows(c).map((r) => [`${r.question}\n  ${r.result}${r.by ? ` (${r.by})` : ""}`, ...r.shown.map((s) => `  - ${s}`), ...(r.note ? [`  Note: ${r.note}`] : [])].join("\n"));
  return [reviewLabel(c).toUpperCase(), c.title, `Checklist: ${c.checklist.name}`, totalText(c), "", ...body, "", reviewLabel(c)].join("\n");
}

/** A cell that starts like a formula gets a quote mark in front, so a spreadsheet shows it as text. */
const cell = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;

export function asCsv(c: CallRecord): string {
  const label = reviewLabel(c);
  const head = ["Review", "Call", "Checklist", "Item", "Result", "Confirmed by a person", "By", "Lines", "Note"];
  const body = rows(c).map((r) => [label, c.title, c.checklist.name, r.question, r.result, r.confirmed ? "Yes" : "No", r.by, r.shown.join(" | "), r.note]);
  return [head, ...body, [label, c.title, c.checklist.name, "Total", totalText(c), isFinal(c) ? "Yes" : "No", c.finished?.by ?? "", "", ""]].map((r) => r.map(cell).join(",")).join("\r\n");
}

export function asJson(c: CallRecord) {
  return { review: reviewLabel(c), final: isFinal(c), title: c.title, checklist: c.checklist.name, added: c.createdAt, finished: c.finished ?? null, total: total(c) ?? null, rows: rows(c) };
}

export function fileName(c: CallRecord, ext: string): string {
  const slug = c.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) || "call";
  return `${isFinal(c) ? "review" : "DRAFT-not-reviewed"}-${slug}.${ext}`;
}
