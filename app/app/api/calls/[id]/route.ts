import { requireApiUser, requireCall, viewFor } from "@/lib/auth";
import { answer, Refusal } from "@/lib/http";
import { deleteAudio, deleteCall } from "@/lib/store";

/** GET /api/calls/<id>: the call as this user may see it. */
export async function GET(_request: Request, ctx: RouteContext<"/api/calls/[id]">) {
  return answer(async () => {
    const { user, call } = await requireCall((await ctx.params).id);
    return { call: viewFor(user, call) };
  });
}

/** DELETE /api/calls/<id>: the call and its recording. With ?only=recording, the words and the review stay. */
export async function DELETE(request: Request, ctx: RouteContext<"/api/calls/[id]">) {
  return answer(async () => {
    const user = await requireApiUser("supervisor");
    const { id } = await ctx.params;
    const only = new URL(request.url).searchParams.get("only");
    if (only === "recording") return { call: await deleteAudio(id, user.name) };
    if (only) throw new Refusal(400, { title: "Check the request", message: "Unknown option." });
    await deleteCall(id);
    return { deleted: true };
  });
}
