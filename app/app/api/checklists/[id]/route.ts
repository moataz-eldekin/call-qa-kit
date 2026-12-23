import { randomUUID } from "node:crypto";
import { requireApiUser } from "@/lib/auth";
import { answer, readJsonBody, Refusal, textField } from "@/lib/http";
import { deleteChecklist, saveChecklist } from "@/lib/store";
import type { ChecklistItem } from "@/lib/types";

/** PUT /api/checklists/<id> {rev, name, items}. Calls that were added before keep their own copy. */
export async function PUT(request: Request, ctx: RouteContext<"/api/checklists/[id]">) {
  return answer(async () => {
    const user = await requireApiUser("supervisor", "admin");
    const body = await readJsonBody(request);
    const raw = Array.isArray(body.items) ? (body.items as Record<string, unknown>[]) : [];
    if (!raw.length || raw.length > 20) throw new Refusal(400, { title: "Check the form", message: "A checklist has 1 to 20 items." });
    const seen = new Set<string>();
    const oneLine = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ") : v);
    const items = raw.map((r, k): ChecklistItem => {
      const at = `Item ${k + 1}`;
      const met = (Array.isArray(r?.met) ? r.met : []).map((m, j) => textField(oneLine(m), `${at}, thing ${j + 1}`, 300)).filter(Boolean);
      if (!met.length || met.length > 5) throw new Refusal(400, { title: "Check the form", message: `${at} needs 1 to 5 things that count as met, one on each line.` });
      const id = typeof r.id === "string" && /^[a-z0-9-]{1,40}$/.test(r.id) && !seen.has(r.id) ? r.id : `item-${randomUUID().slice(0, 8)}`;
      seen.add(id);
      return { id, question: textField(oneLine(r.question), `${at}, the question`, 200, true), met, na: textField(oneLine(r.na), `${at}, does not apply`, 300) };
    });
    return { checklist: await saveChecklist((await ctx.params).id, Number(body.rev), { name: textField(body.name, "The name", 80, true), items }, user.name) };
  });
}

/** DELETE /api/checklists/<id>: calls that used it keep their own copy. */
export async function DELETE(_request: Request, ctx: RouteContext<"/api/checklists/[id]">) {
  return answer(async () => {
    await requireApiUser("supervisor", "admin");
    await deleteChecklist((await ctx.params).id);
    return { deleted: true };
  });
}
