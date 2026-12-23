/**
 * The state of a review: plain code only, shared by the server and the browser.
 *
 * `isFinal` is the one test that every page, export and print uses. `total` returns nothing until it is true.
 */
import type { CallRecord, ChecklistItem, Decision, ItemReview, Status, UrgentReview, User } from "./types";

export const DRAFT_LABEL = "Draft, not reviewed";
/** Shown in place of a final state until the server has confirmed it. See lib/live.ts. */
export const CHECKING = "Checking...";
export const NOT_CONFIRMED_LABEL = "Not confirmed";
export const NOT_FOUND_TEXT = "We did not find this in the call";
export const STATUS_LABELS: Record<Status, string> = { met: "Met", partly: "Partly met", not_met: "Not met", na: "Does not apply" };
export const STATUSES: Status[] = ["met", "partly", "not_met", "na"];
export const isStatus = (v: unknown): v is Status => STATUSES.includes(v as Status);

export function newReview(items: ChecklistItem[]): { items: ItemReview[]; urgent: UrgentReview } {
  return { items: items.map((i) => ({ itemId: i.id, rev: 0 })), urgent: { rev: 0 } };
}

type Reviewed = Pick<CallRecord, "items" | "urgent" | "finished">;

/** What a person still has to confirm: the items, and "Tell someone now". */
export function leftToConfirm(c: Pick<Reviewed, "items" | "urgent">): number {
  return c.items.filter((i) => !i.decision).length + (c.urgent.decision ? 0 : 1);
}

/** Final only when a person confirmed every item, answered "Tell someone now", and pressed Finish. */
export function isFinal(c: Reviewed): boolean {
  return c.items.length > 0 && leftToConfirm(c) === 0 && Boolean(c.finished);
}

/** Met counts 1, partly met a half, not met 0. Items that do not apply are left out. Undefined until the review is final. */
export function total(c: Reviewed): { met: number; partly: number; notMet: number; na: number; points: number; of: number; percent: number | null } | undefined {
  if (!isFinal(c)) return undefined;
  const n = (s: Status) => c.items.filter((i) => i.decision!.status === s).length;
  const [met, partly, notMet, na] = [n("met"), n("partly"), n("not_met"), n("na")];
  const of = met + partly + notMet;
  const points = met + partly / 2;
  return { met, partly, notMet, na, points, of, percent: of ? Math.round((100 * points) / of) : null };
}

export type UrgentState = "tell" | "unknown" | "handed_off" | "none" | "answered";

export function urgentState(c: Pick<CallRecord, "urgent">): UrgentState {
  if (c.urgent.decision) return "answered";
  if (!c.urgent.finding) return "unknown";
  if (!c.urgent.finding.urgent) return "none";
  return c.urgent.finding.handOff ? "handed_off" : "tell";
}

/** The order of the list: "Tell someone now" first, then calls nobody has checked for urgent words, then the rest, newest first. */
export function byUrgency(a: CallRecord, b: CallRecord): number {
  const rank = (c: CallRecord) => {
    const u = urgentState(c);
    if (u === "tell") return 0;
    if (u === "unknown") return 1;
    if (u === "handed_off") return 2;
    return isFinal(c) ? 4 : 3;
  };
  return rank(a) - rank(b) || b.createdAt.localeCompare(a.createdAt);
}

/** Builds a person's decision, and whether it keeps M1's suggestion. */
export function decide(item: ItemReview, status: Status, note: string, by: string): Decision {
  return { status, note, by, at: new Date().toISOString(), agreed: item.suggestion?.status === status, suggested: item.suggestion?.status };
}

export const needsPerson = (i: ItemReview) => !i.decision && !i.suggestion;

/** Front-desk staff see a call only when it is theirs and a person confirmed the whole review. */
export function canView(user: User, call: CallRecord): boolean {
  return user.role !== "staff" || (call.staff?.id === user.id && isFinal(call));
}
