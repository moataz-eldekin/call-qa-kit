/**
 * What happens to a call after it is added, and every change a person can make to it.
 *
 *   transcribe -> who is who -> one M1 request per item, and one for "Tell someone now" -> a person confirms
 *
 * "Tell someone now" is asked for every transcript, also when the app could not tell who is who. The checklist waits for that.
 *
 * A run is started once, by a person. It is never repeated on its own: when a request fails, the item is "Needs a person",
 * and the person can decide it or press the button to ask again.
 */
import { createHash, randomUUID } from "node:crypto";
import { itemRequest, readItem, readUrgent, readWho, urgentRequest, whoRequest } from "./assess";
import { isDemoMode, RUN_TIMEOUT_MS, TRANSCRIBE_WAIT_MS } from "./config";
import { toAppError } from "./errors";
import { Refusal } from "./http";
import { linesFromWords } from "./lines";
import { decide, isFinal, leftToConfirm, STATUS_LABELS } from "./review";
import { sampleAudio, sampleReplies, sampleWords } from "./samples";
import { getCall, readAudio, updateCall } from "./store";
import { askM1, deleteJob, savedM1Call, savedTranscriptionCall, SullyError, transcribe, type M1Request } from "./sully";
import type { ApiCall, AppError, CallRecord, Line, Status, UrgentAnswer, User, Who } from "./types";

const refuse = (title: string, message: string, status = 409) => new Refusal(status, { title, message });
const log = (c: CallRecord, by: string, what: string) => void c.log.push({ at: new Date().toISOString(), by, what });

/** True while a run is really going. A run that is too old has stopped, for example because the server was restarted. */
export function isRunning(c: Pick<CallRecord, "run">): boolean {
  return Boolean(c.run) && Date.now() - Date.parse(c.run!.startedAt) < RUN_TIMEOUT_MS;
}

/** The call as it should be shown when its run has stopped halfway: what arrived stays, and a person can ask for the rest. */
export function withoutStoppedRun(c: CallRecord): CallRecord {
  if (!c.run || isRunning(c)) return c;
  return { ...c, run: undefined, state: !c.words.length ? "failed" : c.whoBy ? "ready" : "speakers", error: { title: "The work stopped halfway", message: "The server was probably restarted. What arrived is saved. You can ask for the rest." } };
}

/** Marks the start of a run (inside the lock) and returns its id. */
export function beginRun(c: CallRecord): string {
  if (isRunning(c)) throw refuse("Still working", "Sully is working on this call. Wait until it is done.");
  c.run = { id: randomUUID(), startedAt: new Date().toISOString() };
  c.error = undefined;
  c.state = !c.words.length ? "transcribing" : "checking";
  return c.run.id;
}

/** Runs what is still missing. Every result is saved as it arrives, and only when this is still the current run. */
export async function runCall(id: string, runId: string): Promise<void> {
  const save = (calls: ApiCall[], change: (c: CallRecord) => void) =>
    updateCall(id, (c) => {
      c.calls.push(...calls); // what was sent is always recorded, also when the result comes too late
      if (c.run?.id === runId) change(c);
    });
  try {
    let call = (await getCall(id))!;

    if (!call.words.length) {
      const { words, calls } = await getWords(call);
      if (!words.length) throw new SullyError({ title: "No words", message: "Sully heard no words in this recording. Check the file and add it again." }, calls);
      call = await save(calls, (c) => {
        c.words = words;
        c.lines = linesFromWords(words);
        c.state = "checking";
      });
    }

    const saved = call.replay && call.sample ? await sampleReplies(call.sample) : undefined;
    const ask = async (body: M1Request, label: string) => {
      if (!saved) return askM1(body, label);
      const reply = saved[requestHash(body)];
      if (reply === undefined) throw new SullyError({ title: "No saved reply", message: "This sample uses saved replies, and there is none for this question. With your Sully keys, the app can ask M1." }, []);
      return { text: reply, call: savedM1Call(body, label, reply) };
    };

    if (!call.whoBy) {
      let calls: ApiCall[] = [];
      let lines: CallRecord["lines"] | undefined;
      let error: AppError | undefined;
      try {
        const res = await ask(whoRequest(call.words, call.lines), "Who speaks in each line");
        calls = [res.call];
        lines = readWho(res.text, call.lines);
      } catch (err) {
        calls = err instanceof SullyError ? err.calls : [];
        error = toAppError(err);
      }
      call = await save(calls, (c) => {
        if (lines) {
          c.lines = lines;
          c.whoBy = "M1 and the voices";
        } else {
          // Nobody is guessed. A person says who is who, and then starts the check. Only the urgent words are read now.
          c.error = error;
        }
      });
    }

    const { words, lines } = call;
    const sides = Boolean(call.whoBy);
    const jobs: Promise<unknown>[] = [];
    if (!call.urgent.finding && !call.urgent.decision) {
      jobs.push(
        settle(ask(urgentRequest(words, lines, sides), "Tell someone now"), (text) => readUrgent(text, lines, sides), "noFinding").then(({ calls, result }) =>
          save(calls, (c) => {
            if (!c.urgent.decision) c.urgent = { rev: c.urgent.rev + 1, keptNote: c.urgent.keptNote, ...result };
          }),
        ),
      );
    }
    call.items.forEach((review, i) => {
      if (!sides || review.suggestion || review.decision) return;
      const item = call.checklist.items[i];
      jobs.push(
        settle(ask(itemRequest(words, lines, item), item.question), (text) => readItem(text, item, lines), "noSuggestion").then(({ calls, result }) =>
          save(calls, (c) => {
            // A person may have decided this item while M1 was reading. The person's answer stays as it is.
            if (!c.items[i].decision) c.items[i] = { itemId: item.id, rev: c.items[i].rev + 1, keptNote: c.items[i].keptNote, ...result };
          }),
        ),
      );
    });
    await Promise.all(jobs);
    await save([], (c) => {
      c.state = c.whoBy ? "ready" : "speakers";
      c.run = undefined;
    });
  } catch (err) {
    if (!(err instanceof SullyError)) console.error(err);
    await save(err instanceof SullyError ? err.calls : [], (c) => {
      c.state = !c.words.length ? "failed" : c.whoBy ? "ready" : "speakers";
      c.error = toAppError(err);
      c.run = undefined;
    }).catch(() => undefined); // the call was deleted while the run was going
  }
}

/** One M1 answer, or why there is none. A failed request never fails the other items. */
async function settle<T extends object, K extends string>(asked: Promise<{ text: string; call: ApiCall }>, read: (text: string) => T, none: K): Promise<{ calls: ApiCall[]; result: T | Record<K, string> }> {
  try {
    const { text, call } = await asked;
    return { calls: [call], result: read(text) };
  } catch (err) {
    const e = toAppError(err);
    return { calls: err instanceof SullyError ? err.calls : [], result: { [none]: `M1 gave no answer. ${e.title}.` } as Record<K, string> };
  }
}

export const requestHash = (body: M1Request) => createHash("sha256").update(JSON.stringify(body)).digest("hex").slice(0, 24);

async function getWords(call: CallRecord): Promise<{ words: CallRecord["words"]; calls: ApiCall[] }> {
  if (call.sample && call.replay) {
    const words = (await sampleWords(call.sample)) ?? [];
    return { words, calls: [savedTranscriptionCall(`${call.sample}.mp3`, words)] };
  }
  const audio = call.sample ? await sampleAudio(call.sample) : call.audio && (await readAudio(call.audio.file));
  if (!audio) throw new SullyError({ title: "No recording", message: "The recording is gone, so it cannot be transcribed." }, []);
  return transcribe(audio, call.sample ? `${call.sample}.mp3` : call.audio!.file, call.audio?.mime ?? "audio/mpeg", TRANSCRIBE_WAIT_MS, {
    created: (job) => updateCall(call.id, (c) => void (c.jobsAtSully = [...(c.jobsAtSully ?? []), job])),
    deleted: (job) => updateCall(call.id, (c) => forgetJob(c, job)),
  });
}

const forgetJob = (c: CallRecord, job: string) => void (c.jobsAtSully = c.jobsAtSully?.filter((j) => j !== job));

/** A person asks Sully again to delete the recording that is still there. One request for each job, and not billable. */
export async function deleteAtSully(id: string, by: User): Promise<CallRecord> {
  let call = await updateCall(id, (c) => {
    if (isRunning(c)) throw refuse("Still working", "Sully is working on this call. Wait until it is done.");
    if (!c.jobsAtSully?.length) throw refuse("Nothing to delete", "Sully has no recording of this call any more.");
  });
  let error: AppError | undefined;
  for (const job of call.jobsAtSully ?? []) {
    const res = await deleteJob(job).catch((err) => ({ call: undefined, gone: false, error: toAppError(err) }));
    call = await updateCall(id, (c) => {
      if (res.call) c.calls.push(res.call);
      if (res.gone) forgetJob(c, job);
      log(c, by.name, res.gone ? "Deleted the recording at Sully" : "Asked Sully again to delete the recording. It did not work");
    });
    if (!res.gone) error = "error" in res ? res.error : { title: "", message: "" };
  }
  if (error) throw refuse("Still not deleted at Sully", error.title ? `${error.title}. ${error.message}` : "Sully did not confirm the delete. Try again later.", 502);
  return call;
}

// ---------- What a person can do. Each one runs inside the store's lock. ----------

/** Ask again for what has no answer yet. With keys, a sample that used saved replies now asks M1 for real. */
export function askAgain(c: CallRecord, by: User): string {
  if (c.words.length && c.whoBy && c.items.every((i) => i.suggestion || i.decision) && (c.urgent.finding || c.urgent.decision)) throw refuse("Nothing to ask", "Every item has a suggestion or was decided by a person.");
  if (c.replay && !isDemoMode()) c.replay = false;
  const id = beginRun(c);
  log(c, by.name, "Asked Sully again for what was missing");
  return id;
}

const VOICE_ONLY = "The side was set for the whole voice, not for this line.";
const OTHER_SIDE: Record<Who, Who> = { desk: "caller", caller: "desk", other: "other" };
export type SpeakerChange = { n: number; who: Who };
export type VoiceChange = { voice: number; who: Who };

/**
 * A person says who speaks. M1's answers were given for the old lines, so they go, and confirmed items go back to "to confirm".
 *   changes   single lines that the person set. Only these lose the mark "Speaker unclear".
 *   swap      the front desk and the caller change places. That changes the sides, not how sure anybody is, so every mark stays.
 *   voices    everything one voice says. The lines are marked, unless the whole call has one side.
 * One side only is possible: a call that nobody answered has no front desk.
 */
export function changeSpeakers(c: CallRecord, changes: SpeakerChange[], by: User, whole: { swap?: boolean; voices?: VoiceChange[] } = {}): void {
  if (isRunning(c)) throw refuse("Still working", "M1 is reading this call. Change the speakers when it is done.");
  if (!c.lines.length) throw refuse("No lines yet", "This call has no transcript yet.");
  const next = new Map(changes.map((x) => [x.n, x.who]));
  const byVoice = new Map((whole.voices ?? []).map((x) => [x.voice, x.who]));
  if (!next.size && !byVoice.size && !whole.swap) throw refuse("Nothing to save", "No line was changed.", 400);
  for (const n of next.keys()) if (!c.lines.some((l) => l.n === n)) throw refuse("Check the lines", `Line ${n} is not in this call.`, 400);
  const first = !c.whoBy;
  if (first && c.lines.some((l) => !next.has(l.n) && !byVoice.has(l.voice))) throw refuse("Who is who?", "Say who speaks in every line. When nobody answered the call, every line is the caller.", 400);
  let lines = c.lines.map((l): Line => {
    if (next.has(l.n)) return { ...l, who: next.get(l.n)!, fixedBy: by.name };
    if (byVoice.has(l.voice)) return { ...l, who: byVoice.get(l.voice)!, fixedBy: undefined, unclear: l.unclear ?? VOICE_ONLY };
    return whole.swap ? { ...l, who: OTHER_SIDE[l.who] } : l;
  });
  // The person said that the whole call has one side. There is nothing left to mix up.
  if (byVoice.size && new Set(lines.map((l) => l.who)).size === 1) lines = lines.map((l) => ({ ...l, fixedBy: by.name }));
  const changed = lines.filter((l, i) => l.who !== c.lines[i].who).length;
  c.lines = lines;
  c.whoBy = by.name;
  if (c.state === "speakers") c.state = "ready";
  log(c, by.name, `${whole.swap ? "Swapped the front desk and the caller" : byVoice.size ? "Said which voice is who" : "Set who speaks"}: ${next.size} line${next.size === 1 ? "" : "s"} checked, ${changed} changed`);
  if (!changed && !first) return; // the person agreed with the lines as they were
  c.finished = undefined;
  c.error = undefined;
  c.items = c.items.map((i) => ({ itemId: i.itemId, rev: i.rev + 1, keptNote: i.decision?.note || i.keptNote, noSuggestion: first ? undefined : "The speakers were changed after M1's answer." }));
  const f = c.urgent.finding;
  const handOffLines = f?.handOffLines.filter((n) => lines.find((l) => l.n === n)?.who === "desk") ?? [];
  const finding = f && { ...f, handOffLines, handOff: handOffLines.length > 0 };
  if (first && c.urgent.decision) {
    c.urgent = { ...c.urgent, finding, rev: c.urgent.rev + 1 }; // the person answered from the words and the sound, before any side was named
    return;
  }
  c.urgent = {
    rev: c.urgent.rev + 1,
    keptNote: c.urgent.decision?.note || c.urgent.keptNote,
    // An urgent mark is never taken away by a change of speakers. "Nothing urgent" is, because it has to be read again.
    ...(f?.urgent ? { finding } : { noFinding: first ? (f ? "M1 found nothing urgent before anybody had said who speaks. Now it has to read the call again." : c.urgent.noFinding) : "The speakers were changed after M1's answer." }),
  };
}

function checkRev(now: number, sent: unknown) {
  if (sent !== now) throw refuse("This item changed", "Someone else changed this item, or an earlier save did go through. The page now shows the newest version. Your note is still here.");
}
function reopen(c: CallRecord, by: User) {
  if (!c.finished) return;
  c.finished = undefined;
  log(c, by.name, "Opened the finished review again");
}

/** Agree with an item, or change it. `status` null takes a confirmed item back to "to confirm". */
export function confirmItem(c: CallRecord, itemId: string, input: { status: Status | null; note: string; rev: unknown }, by: User): void {
  const i = c.items.findIndex((x) => x.itemId === itemId);
  if (i < 0) throw refuse("Not found", "This item is not on the checklist of this call.", 404);
  if (!c.words.length || !c.whoBy) throw refuse("Not ready", "This call has no checked transcript yet.");
  const item = c.items[i];
  checkRev(item.rev, input.rev);
  reopen(c, by);
  const question = c.checklist.items[i].question;
  if (input.status === null) {
    if (!item.decision) throw refuse("Nothing to take back", "This item is not confirmed.");
    c.items[i] = { ...item, decision: undefined, keptNote: item.decision.note || undefined, rev: item.rev + 1 };
    log(c, by.name, `Took back: ${question}`);
    return;
  }
  const decision = decide(item, input.status, input.note, by.name);
  c.items[i] = { ...item, decision, keptNote: undefined, rev: item.rev + 1 };
  const was = item.suggestion ? (decision.agreed ? "agreed with M1" : `M1 suggested ${STATUS_LABELS[item.suggestion.status]}`) : "no suggestion";
  log(c, by.name, `Confirmed ${STATUS_LABELS[input.status]} (${was}): ${question}`);
}

const URGENT_LOG: Record<UrgentAnswer, string> = { told: "someone was told", handed_off: "the call shows the hand-off", not_urgent: "nothing urgent" };

export function answerUrgent(c: CallRecord, input: { answer: UrgentAnswer | null; note: string; rev: unknown }, by: User): void {
  if (!c.words.length) throw refuse("Not ready", "This call has no transcript yet.");
  checkRev(c.urgent.rev, input.rev);
  reopen(c, by);
  if (input.answer === null) {
    if (!c.urgent.decision) throw refuse("Nothing to take back", "This is not answered yet.");
    c.urgent = { ...c.urgent, decision: undefined, keptNote: c.urgent.decision.note || undefined, rev: c.urgent.rev + 1 };
    log(c, by.name, "Took back the answer to Tell someone now");
    return;
  }
  if (input.answer === "told" && !input.note) throw refuse("Who was told?", "Write who you told, and when.", 400);
  c.urgent = { ...c.urgent, keptNote: undefined, rev: c.urgent.rev + 1, decision: { answer: input.answer, note: input.note, by: by.name, at: new Date().toISOString() } };
  log(c, by.name, `Tell someone now: ${URGENT_LOG[input.answer]}`);
}

export function finishReview(c: CallRecord, by: User): void {
  if (isFinal(c)) throw refuse("Already finished", "This review is finished.");
  const left = leftToConfirm(c);
  if (left) throw refuse("Not finished", `${left} item${left === 1 ? " is" : "s are"} still to confirm.`);
  if (isRunning(c)) throw refuse("Still working", "M1 is still reading this call.");
  c.finished = { by: by.name, at: new Date().toISOString() };
  log(c, by.name, "Finished the review");
}

export function addReply(c: CallRecord, text: string, by: User): void {
  if (!isFinal(c)) throw refuse("Not ready", "This review is open again, so a reply is not possible now. Your text is still here.");
  if (by.role === "staff" && c.staff?.id !== by.id) throw refuse("Not found", "This call does not exist.", 404);
  c.replies.push({ by: by.name, byId: by.id, at: new Date().toISOString(), text });
}
