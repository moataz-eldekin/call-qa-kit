import { requireApiUser } from "@/lib/auth";
import { answer } from "@/lib/http";
import { finishReview } from "@/lib/pipeline";
import { updateCall } from "@/lib/store";

/** POST /api/calls/<id>/finish: refused until a person confirmed every item. */
export async function POST(_request: Request, ctx: RouteContext<"/api/calls/[id]/finish">) {
  return answer(async () => {
    const user = await requireApiUser("supervisor");
    return { call: await updateCall((await ctx.params).id, (c) => finishReview(c, user)) };
  });
}
