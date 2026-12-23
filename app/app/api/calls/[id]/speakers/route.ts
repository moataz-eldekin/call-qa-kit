import { after } from "next/server";
import { requireApiUser } from "@/lib/auth";
import { answer, readJsonBody, Refusal } from "@/lib/http";
import { askAgain, changeSpeakers, runCall } from "@/lib/pipeline";
import { updateCall } from "@/lib/store";
import type { Who } from "@/lib/types";

export const maxDuration = 300;

const isWho = (v: unknown): v is Who => v === "desk" || v === "caller" || v === "other";

/**
 * POST /api/calls/<id>/speakers {changes: [{n, who}], voices: [{voice, who}], swap, ask}: a person says who speaks.
 * `changes` are single lines, `voices` a whole voice, `swap` both sides. With `ask`, M1 then reads the call again.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/calls/[id]/speakers">) {
  return answer(async () => {
    const user = await requireApiUser("supervisor");
    const { id } = await ctx.params;
    const body = await readJsonBody(request);
    const list = (key: "changes" | "voices", number: "n" | "voice") =>
      (Array.isArray(body[key]) ? (body[key] as Record<string, unknown>[]) : []).map((c) => {
        if (!c || !Number.isInteger(c[number]) || !isWho(c.who)) throw new Refusal(400, { title: "Check the lines", message: "Each change needs a line or voice number, and who speaks." });
        return { number: c[number] as number, who: c.who };
      });
    const changes = list("changes", "n").map(({ number, who }) => ({ n: number, who }));
    const voices = list("voices", "voice").map(({ number, who }) => ({ voice: number, who }));
    let runId: string | undefined;
    const call = await updateCall(id, (c) => {
      changeSpeakers(c, changes, user, { swap: body.swap === true, voices });
      if (body.ask === true) runId = askAgain(c, user);
    });
    if (runId) after(() => runCall(id, runId!));
    return { call };
  });
}
