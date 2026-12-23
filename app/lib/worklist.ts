/** The list of calls as rows: what a person needs to choose the next call, and nothing more. No scores. */
import { isRunning } from "./pipeline";
import { byUrgency, canView, isFinal, leftToConfirm, urgentState, type UrgentState } from "./review";
import type { CallRecord, User } from "./types";

export type CallRow = {
  id: string;
  title: string;
  checklist: string;
  createdAt: string;
  replies: number;
  final: boolean;
  /** What a person should do next with this call, in a few words. For a finished review, who confirmed it. */
  next: string;
  /** Not for front-desk staff, and not while Sully is still reading the call. */
  urgent?: UrgentState;
};

function next(c: CallRecord): string {
  if (isRunning(c)) return "Sully is working on it";
  if (c.state === "failed") return "The transcription failed. Open it to try again";
  if (!c.whoBy) return "Say who is who";
  if (isFinal(c)) return `by ${c.finished!.by}`;
  const left = leftToConfirm(c);
  return left ? `${left} of ${c.items.length + 1} to confirm` : "All confirmed. Finish the review";
}

export function callRows(user: User, calls: CallRecord[]): CallRow[] {
  const staff = user.role === "staff";
  return calls
    .filter((c) => canView(user, c))
    .sort(staff ? (a, b) => b.createdAt.localeCompare(a.createdAt) : byUrgency)
    .map((c) => {
      const u = urgentState(c);
      return { id: c.id, title: c.title, checklist: c.checklist.name, createdAt: c.createdAt, replies: c.replies.length, final: isFinal(c), next: next(c), urgent: staff || (u === "unknown" && isRunning(c)) ? undefined : u };
    });
}
