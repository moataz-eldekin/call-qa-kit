import { requireApiUser } from "@/lib/auth";
import { answer } from "@/lib/http";
import { deleteAtSully } from "@/lib/pipeline";

/** POST /api/calls/<id>/delete-at-sully: a person asks Sully again to delete the recording. Not billable. 502 when Sully does not confirm it. */
export async function POST(_request: Request, ctx: RouteContext<"/api/calls/[id]/delete-at-sully">) {
  return answer(async () => {
    const user = await requireApiUser("supervisor");
    return { call: await deleteAtSully((await ctx.params).id, user) };
  });
}
