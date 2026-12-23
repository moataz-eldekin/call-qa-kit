import { requireApiUser } from "@/lib/auth";
import { audioResponse } from "@/lib/audio-response";
import { answer, Refusal } from "@/lib/http";
import { sampleAudio } from "@/lib/samples";

/** GET /api/samples/<slug>/audio: a made-up call, to listen to before adding it. */
export async function GET(request: Request, ctx: RouteContext<"/api/samples/[slug]/audio">) {
  return answer(async () => {
    await requireApiUser("supervisor");
    const buf = await sampleAudio((await ctx.params).slug);
    if (!buf) throw new Refusal(404, { title: "Not found", message: "There is no such sample." });
    return audioResponse(request, buf, "audio/mpeg");
  });
}
