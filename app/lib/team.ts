/** The team page: confirmed reviews only, per checklist item, with no names. Plain counting. */
import { isFinal } from "./review";
import type { CallRecord, ChecklistItem, Status } from "./types";

export type TeamRow = {
  key: string;
  question: string;
  /** False when the wording of the item was changed later. Reviews with the old wording are counted apart. */
  current: boolean;
  counts: Record<Status, number>;
  reviews: number;
  /** Items where M1 had a suggestion, and how many of those the person changed. */
  suggested: number;
  changed: number;
};
export type TeamList = { id: string; name: string; reviews: number; rows: TeamRow[] };

const wording = (i: ChecklistItem) => JSON.stringify([i.question, i.met, i.na]);

export function teamView(calls: CallRecord[], checklists: { id: string; name: string; items: ChecklistItem[] }[]): TeamList[] {
  const lists = new Map<string, TeamList>();
  for (const c of calls.filter(isFinal)) {
    const now = checklists.find((l) => l.id === c.checklist.id);
    const list = lists.get(c.checklist.id) ?? { id: c.checklist.id, name: now?.name ?? c.checklist.name, reviews: 0, rows: [] };
    lists.set(c.checklist.id, list);
    list.reviews++;
    c.items.forEach((review, k) => {
      const item = c.checklist.items[k];
      const key = `${item.id}:${wording(item)}`;
      let row = list.rows.find((r) => r.key === key);
      if (!row) {
        const latest = now?.items.find((i) => i.id === item.id);
        row = { key, question: item.question, current: Boolean(latest && wording(latest) === wording(item)), counts: { met: 0, partly: 0, not_met: 0, na: 0 }, reviews: 0, suggested: 0, changed: 0 };
        list.rows.push(row);
      }
      const d = review.decision!;
      row.reviews++;
      row.counts[d.status]++;
      if (d.suggested) {
        row.suggested++;
        if (!d.agreed) row.changed++;
      }
    });
  }
  return [...lists.values()].sort((a, b) => a.name.localeCompare(b.name));
}
