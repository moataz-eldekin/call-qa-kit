import { requireCall } from "@/lib/auth";
import { audioResponse } from "@/lib/audio-response";
import { answer, Refusal } from "@/lib/http";
import { sampleAudio } from "@/lib/samples";
import { readAudio } from "@/lib/store";

/** GET /api/calls/<id>/audio: the recording, for the player. */
export async function GET(request: Request, ctx: RouteContext<"/api/calls/[id]/audio">) {
  return answer(async () => {
    const { call } = await requireCall((await ctx.params).id);
    const buf = call.sample ? await sampleAudio(call.sample) : call.audio && (await readAudio(call.audio.file));
    if (!buf) throw new Refusal(404, { title: "No recording", message: "The recording was deleted. The transcript is still here." });
    return audioResponse(request, buf, call.audio?.mime ?? "audio/mpeg");
  });
}
