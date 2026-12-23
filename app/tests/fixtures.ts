import { linesFromWords } from "../lib/lines";
import { newReview } from "../lib/review";
import type { CallRecord, ChecklistItem, Status, Suggestion, User, Word } from "../lib/types";

export const words = (text: string, s = 0, from = 0): Word[] => text.split(" ").map((w, i) => ({ w, c: 0.9, s, start: from + i * 0.4, end: from + i * 0.4 + 0.3 }));
export const talk: Word[] = [...words("Good morning, Lakeview. This is Maya.", 0, 0), ...words("Hi, I need a visit.", 1, 4), ...words("Sure. Is there anything else?", 0, 8), ...words("No, thanks.", 1, 12)];
export const items: ChecklistItem[] = [
  { id: "a", question: "Did the front desk greet the caller?", met: ["The clinic is named", "The person is named"], na: "The recording starts late" },
  { id: "b", question: "Is there a number?", met: ["A number is said"], na: "" },
  { id: "c", question: "Anything else?", met: ["The front desk asks"], na: "The caller is handed over" },
];
export const suggestion = (status: Status): Suggestion => ({ status, parts: [], lines: status === "not_met" ? [] : [1], nearby: status === "not_met" ? [2] : [], at: "2026-01-01T00:00:00Z", ...(status === "not_met" ? {} : { reason: "A short reason." }) });
export const dana: User = { id: "u-dana", role: "supervisor", name: "Dana Whitfield", email: "d@example.com", createdAt: "" };
export const maya: User = { id: "u-maya", role: "staff", name: "Maya Lopez", email: "m@example.com", createdAt: "" };
export const owen: User = { ...maya, id: "u-owen", name: "Owen Clark" };
export const admin: User = { ...dana, id: "u-admin", role: "admin", name: "Admin" };

export function makeCall(over: Partial<CallRecord> = {}): CallRecord {
  const lines = linesFromWords(talk).map((l) => ({ ...l, who: l.voice === 0 ? ("desk" as const) : ("caller" as const) }));
  return {
    id: "call-1", createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z", version: 1, demo: true, title: "Test call", createdBy: { id: dana.id, name: dana.name }, staff: { id: maya.id, name: maya.name },
    source: "upload", sourceName: "x.mp3", replay: false, checklist: { id: "list", name: "Test list", items, rev: 1 }, state: "ready", words: talk, lines, whoBy: "M1 and the voices",
    ...newReview(items), replies: [], log: [], calls: [], ...over,
  };
}
