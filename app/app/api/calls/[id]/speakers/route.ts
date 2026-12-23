import { after } from "next/server";
import { requireApiUser } from "@/lib/auth";
import { answer, readJsonBody, Refusal } from "@/lib/http";
import { askAgain, changeSpeakers, runCall } from "@/lib/pipeline";
import { updateCall } from "@/lib/store";
import type { Who } from "@/lib/types";

export const maxDuration = 300;

/** POST /api/calls/<id>/speakers {changes: [{n, who}], ask}: a person says who speaks. With `ask`, M1 then reads the call again. */
export async function POST(request: Request, ctx: RouteContext<"/api/calls/[id]/speakers">) {
  return answer(async () => {
    const user = await requireApiUser("supervisor");
    const { id } = await ctx.params;
    const body = await readJsonBody(request);
    const raw = Array.isArray(body.changes) ? (body.changes as { n?: unknown; who?: unknown }[]) : [];
    const changes = raw.map((c) => {
      if (!c || !Number.isInteger(c.n) || !["desk", "caller", "other"].includes(String(c.who))) throw new Refusal(400, { title: "Check the lines", message: "Each change needs a line number and who speaks." });
      return { n: c.n as number, who: c.who as Who };
    });
    let runId: string | undefined;
    const call = await updateCall(id, (c) => {
      changeSpeakers(c, changes, user);
      if (body.ask === true) runId = askAgain(c, user);
    });
    if (runId) after(() => runCall(id, runId!));
    return { call };
  });
}
