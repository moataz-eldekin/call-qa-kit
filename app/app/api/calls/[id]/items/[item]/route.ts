import { requireApiUser } from "@/lib/auth";
import { answer, readJsonBody, Refusal, textField } from "@/lib/http";
import { confirmItem } from "@/lib/pipeline";
import { isStatus } from "@/lib/review";
import { updateCall } from "@/lib/store";

/** PATCH /api/calls/<id>/items/<item> {status, note, rev}: a person confirms one item. status null takes it back. */
export async function PATCH(request: Request, ctx: RouteContext<"/api/calls/[id]/items/[item]">) {
  return answer(async () => {
    const user = await requireApiUser("supervisor");
    const { id, item } = await ctx.params;
    const body = await readJsonBody(request);
    const { status } = body;
    if (status !== null && !isStatus(status)) throw new Refusal(400, { title: "Check the form", message: "Choose met, partly met, not met or does not apply." });
    const note = textField(body.note, "The note", 1000);
    return { call: await updateCall(id, (c) => confirmItem(c, item, { status, note, rev: body.rev }, user)) };
  });
}
