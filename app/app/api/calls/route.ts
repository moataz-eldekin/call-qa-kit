import { randomUUID } from "node:crypto";
import { after } from "next/server";
import { requireApiUser } from "@/lib/auth";
import { isDemoMode, MAX_UPLOAD_BYTES } from "@/lib/config";
import { answer, Refusal, textField } from "@/lib/http";
import { beginRun, runCall } from "@/lib/pipeline";
import { newReview } from "@/lib/review";
import { getSample } from "@/lib/samples";
import { addCall, getChecklist, getUser, listCalls } from "@/lib/store";
import type { CallRecord } from "@/lib/types";
import { sniffAudio } from "@/lib/upload";
import { callRows } from "@/lib/worklist";

export const maxDuration = 300;

/** GET /api/calls: the list as this user may see it, in the order of the page. */
export async function GET() {
  return answer(async () => ({ calls: callRows(await requireApiUser(), await listCalls()) }));
}

/**
 * POST /api/calls (form data): adds a call and starts the run. Answers at once; the page then reads the call until it is done.
 *   sample, live ("yes" to send it to Sully)  or  audio, title, consent ("yes")
 *   checklist, staff (optional)
 */
export async function POST(request: Request) {
  return answer(async () => {
    const user = await requireApiUser("supervisor");
    const form = await request.formData().catch(() => {
      throw new Refusal(400, { title: "Check the form", message: "The form did not arrive in full. Add the recording again." });
    });
    const list = await getChecklist(String(form.get("checklist") ?? ""));
    if (!list) throw new Refusal(400, { title: "Check the form", message: "Choose a checklist." });
    const staffId = String(form.get("staff") ?? "");
    const staff = staffId ? await getUser(staffId) : undefined;
    if (staffId && staff?.role !== "staff") throw new Refusal(400, { title: "Check the form", message: "Choose a front-desk staff member from the list." });

    const now = new Date().toISOString();
    const demo = isDemoMode();
    const call: CallRecord = {
      id: randomUUID(),
      createdAt: now,
      updatedAt: now,
      version: 1,
      demo,
      title: "",
      createdBy: { id: user.id, name: user.name },
      staff: staff && { id: staff.id, name: staff.name },
      source: "upload",
      sourceName: "",
      replay: false,
      checklist: { id: list.id, name: list.name, items: list.items, rev: list.rev },
      state: "transcribing",
      words: [],
      lines: [],
      ...newReview(list.items),
      replies: [],
      log: [{ at: now, by: user.name, what: "Added the call" }],
      calls: [],
    };

    let audio: Buffer | undefined;
    const slug = String(form.get("sample") ?? "");
    if (slug) {
      const sample = await getSample(slug);
      if (!sample) throw new Refusal(400, { title: "Check the form", message: "Choose a sample call." });
      Object.assign(call, { source: "sample", sample: slug, title: sample.title, sourceName: "Made-up sample call", replay: demo || form.get("live") !== "yes" });
    } else {
      if (demo) throw new Refusal(400, { title: "Needs your Sully keys", message: "The app runs in demo mode, so it cannot transcribe your recording. Add SULLY_ACCOUNT_ID and SULLY_API_KEY to .env.local, or use a sample call." });
      if (form.get("consent") !== "yes") throw new Refusal(400, { title: "Check the form", message: "Confirm that the people on the call were told about the recording and the review." });
      call.title = textField(form.get("title"), "The title", 100, true);
      const file = form.get("audio");
      if (!(file instanceof File) || !file.size) throw new Refusal(400, { title: "Check the form", message: "Choose a recording." });
      if (file.size > MAX_UPLOAD_BYTES) throw new Refusal(413, { title: "File too large", message: "Recordings can be at most 50 MB." });
      audio = Buffer.from(await file.arrayBuffer());
      const kind = sniffAudio(audio);
      if (kind === "m4a") throw new Refusal(400, { title: "This file type does not work", message: "Sully Transcription did not accept .m4a and .mp4 files in our tests. Save the recording as MP3 or WAV." });
      if (!kind) throw new Refusal(400, { title: "This is not a recording", message: "Use an MP3, WAV, FLAC, OGG or WebM file." });
      call.audio = { file: `${call.id}.${kind.ext}`, mime: kind.mime, bytes: audio.length };
      call.sourceName = file.name.slice(0, 120);
      call.consent = { by: user.name, at: now };
    }
    const runId = beginRun(call);
    await addCall(call, audio);
    after(() => runCall(call.id, runId));
    return { id: call.id };
  });
}
