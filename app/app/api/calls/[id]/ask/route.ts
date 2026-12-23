import { after } from "next/server";
import { requireApiUser } from "@/lib/auth";
import { answer } from "@/lib/http";
import { askAgain, runCall } from "@/lib/pipeline";
import { updateCall } from "@/lib/store";

export const maxDuration = 300;

/** POST /api/calls/<id>/ask: a person asks Sully again for what is still missing. Billable, so it never happens on its own. */
export async function POST(_request: Request, ctx: RouteContext<"/api/calls/[id]/ask">) {
  return answer(async () => {
    const user = await requireApiUser("supervisor");
    const { id } = await ctx.params;
    let runId = "";
    const call = await updateCall(id, (c) => void (runId = askAgain(c, user)));
    after(() => runCall(id, runId));
    return { call };
  });
}
