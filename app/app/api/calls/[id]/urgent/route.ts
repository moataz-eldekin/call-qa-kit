import { requireApiUser } from "@/lib/auth";
import { answer, readJsonBody, Refusal, textField } from "@/lib/http";
import { answerUrgent } from "@/lib/pipeline";
import { updateCall } from "@/lib/store";
import type { UrgentAnswer } from "@/lib/types";

/** PATCH /api/calls/<id>/urgent {answer, note, rev}: a person answers "Tell someone now". answer null takes it back. */
export async function PATCH(request: Request, ctx: RouteContext<"/api/calls/[id]/urgent">) {
  return answer(async () => {
    const user = await requireApiUser("supervisor");
    const { id } = await ctx.params;
    const body = await readJsonBody(request);
    const a = body.answer;
    if (a !== null && a !== "told" && a !== "handed_off" && a !== "not_urgent") throw new Refusal(400, { title: "Check the form", message: "Choose one of the answers." });
    const note = textField(body.note, "The note", 1000);
    return { call: await updateCall(id, (c) => answerUrgent(c, { answer: a as UrgentAnswer | null, note, rev: body.rev }, user)) };
  });
}
