import { requireApiUser, viewFor } from "@/lib/auth";
import { answer, readJsonBody, textField } from "@/lib/http";
import { addReply } from "@/lib/pipeline";
import { updateCall } from "@/lib/store";

/** POST /api/calls/<id>/reply {text}: the front-desk staff member (or the supervisor) writes back on a finished review. */
export async function POST(request: Request, ctx: RouteContext<"/api/calls/[id]/reply">) {
  return answer(async () => {
    const user = await requireApiUser("supervisor", "staff");
    const text = textField((await readJsonBody(request)).text, "The reply", 2000, true);
    return { call: viewFor(user, await updateCall((await ctx.params).id, (c) => addReply(c, text, user))) };
  });
}
