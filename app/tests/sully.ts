/**
 * Whole runs against a made-up Sully on this computer (fetch is replaced, nothing is sent): calls where only one side speaks, the
 * urgent check before anybody knows who is who, and a recording that Sully did not delete. Run: npx tsx tests/sully.ts
 */
import { savedTranscriptionCall } from "@/lib/sully";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { CallRecord, Who } from "../lib/types";
import { check, done, refused, same } from "./harness";
import { dana, items, makeCall, words } from "./fixtures";

type Mode = { who?: unknown; urgent?: unknown; del?: number | "down"; job?: "failed" };
const N = 4; // lines in the made-up call
const spoken = [...words("Hello?", 0, 0), ...words("My little boy swallowed some heart tablets.", 0, 2), ...words("Can somebody pick up?", 0, 6), ...words("Go to the emergency room now.", 0, 9)];
const everyLine = (who: Who) => ({ lines: Array.from({ length: N }, (_, i) => [i + 1, who]) });
const URGENT = { said: "tablets", urgent: "yes", lines: [2], hand_off: "no", hand_off_lines: [], reason: "A child swallowed tablets." };
const NOT_URGENT = { said: "", urgent: "no", lines: [], hand_off: "no", hand_off_lines: [], reason: "" };

let mode: Mode = {};
let sent: { method: string; kind: string; body?: string }[] = [];
const json = (status: number, body: unknown) => new Response(status === 204 ? null : JSON.stringify(body), { status });

globalThis.fetch = (async (url: string, init: RequestInit = {}) => {
  const method = init.method ?? "GET";
  if (String(url).includes("/audio/transcriptions")) {
    sent.push({ method, kind: "job" });
    if (method === "POST") return json(201, { data: { id: "job-1" } });
    if (method === "DELETE") {
      if (mode.del === "down") throw new Error("connection refused");
      return json(mode.del ?? 204, { error: { code: "internal", message: "cannot delete" } });
    }
    if (mode.job === "failed") return json(200, { data: { id: "job-1", status: "failed", error: { message: "bad audio" } } });
    return json(200, { data: { id: "job-1", status: "completed", result: { channels: [{ words: spoken.map((w) => ({ word: w.w, start: w.start, end: w.end, confidence: w.c, speaker: w.s })) }] } } });
  }
  const { messages } = JSON.parse(String(init.body)) as { messages: { content: string }[] };
  const kind = messages[0].content.includes("say who speaks") ? "who" : messages[0].content.includes("hand_off") ? "urgent" : "item";
  sent.push({ method, kind, body: messages[1].content });
  const reply = kind === "who" ? (mode.who ?? everyLine("caller")) : kind === "urgent" ? (mode.urgent ?? URGENT) : { condition: "", applies: "yes", applies_lines: [], things: [{ thing: 1, said: "", found: "no", lines: [] }, { thing: 2, said: "", found: "no", lines: [] }], nearby: [3], answer: "not met", reason: "" };
  if (reply === 500) return json(500, { error: { code: "internal", message: "down" } });
  return json(200, { choices: [{ message: { content: JSON.stringify(reply) } }], usage: { prompt_tokens: 10, completion_tokens: 5 } });
}) as typeof fetch;

async function main() {
  const app = process.cwd();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "callqa-test-"));
  fs.symlinkSync(path.join(app, "config"), path.join(tmp, "config"));
  process.chdir(tmp);
  Object.assign(process.env, { SULLY_API_KEY: "test", SULLY_ACCOUNT_ID: "test", SULLY_API_BASE_URL: "http://127.0.0.1:1" });
  const store = await import("../lib/store");
  const pipeline = await import("../lib/pipeline");
  const { beginRun, runCall, askAgain, changeSpeakers, confirmItem, answerUrgent, finishReview } = pipeline;
  const { deleteAtSully } = pipeline as unknown as { deleteAtSully?: (id: string, by: typeof dana) => Promise<CallRecord> };
  const { byUrgency, isFinal, newReview } = await import("../lib/review");
  const { linesFromWords } = await import("../lib/lines");

  /** A call that already has its words (or, with `upload`, only a recording), run from the start. */
  async function start(id: string, m: Mode, upload = false): Promise<CallRecord> {
    mode = m;
    sent = [];
    const call = makeCall({ id, whoBy: undefined, words: upload ? [] : spoken, lines: upload ? [] : linesFromWords(spoken), ...newReview(items), audio: upload ? { file: `${id}.mp3`, mime: "audio/mpeg", bytes: 3 } : undefined });
    const run = beginRun(call);
    await store.addCall(call, upload ? Buffer.from("abc") : undefined);
    await runCall(id, run);
    return (await store.getCall(id))!;
  }
  const ask = async (id: string, change: (c: CallRecord) => void) => {
    let run = "";
    await store.updateCall(id, (c) => {
      change(c);
      run = askAgain(c, dana);
    });
    await runCall(id, run);
    return (await store.getCall(id))!;
  };
  const kinds = () => sent.map((s) => s.kind);
  const all = (who: Who) => Array.from({ length: N }, (_, i) => ({ n: i + 1, who }));

  // Nobody answers the phone: one voice, only the caller.
  let c = await start("nobody", {});
  check("one side only: the app still asks a person who is who", c.state === "speakers" && !c.whoBy && !c.run);
  check("one side only: the urgent check is sent before the sides are known", kinds().includes("urgent") && c.urgent.finding?.urgent === true, kinds());
  check("one side only: no item is sent before the sides are known", !kinds().includes("item"));
  check("sides not known: M1 is not told a side", !/FRONT DESK|CALLER|SOMEONE ELSE/.test(sent.find((s) => s.kind === "urgent")?.body ?? "CALLER"));
  same("one side only: at the top of the list", [makeCall({ id: "none", urgent: { rev: 0, finding: { urgent: false, handOff: false, lines: [], handOffLines: [], at: "" } } }), c].sort(byUrgency)[0].id, "nobody");
  c = await store.updateCall("nobody", (x) => answerUrgent(x, { answer: "told", note: "Joan, 10:05", rev: x.urgent.rev }, dana)).catch(() => c);
  check("a person can answer Tell someone now before the sides are known", c.urgent.decision?.answer === "told");
  await refused("the first time, every line needs a side", 400, () => store.updateCall("nobody", (x) => changeSpeakers(x, [{ n: 1, who: "caller" }], dana)));
  c = await ask("nobody", (x) => changeSpeakers(x, all("caller"), dana)).catch(() => c);
  check("a person can say that only the caller speaks", c.whoBy === dana.name && c.state === "ready" && c.lines.every((l) => l.who === "caller"));
  check("then every item is read, and the answer about urgent words stays", c.items.every((i) => i.suggestion?.status === "not_met" || i.noSuggestion) && c.urgent.decision?.answer === "told");
  for (const i of c.items) c = await store.updateCall("nobody", (x) => confirmItem(x, i.itemId, { status: "not_met", note: "", rev: i.rev }, dana)).catch(() => c);
  c = await store.updateCall("nobody", (x) => finishReview(x, dana)).catch(() => c);
  check("a call with one side can be finished", isFinal(c));

  // The urgent check does not wait for a good answer about the speakers, and says so when it could not run.
  c = await start("who-down", { who: 500 });
  check("who speaks failed: the urgent check still ran", c.state === "speakers" && Boolean(c.error) && c.urgent.finding?.urgent === true);
  c = await start("both-down", { who: 500, urgent: 500 });
  check("both failed: not checked, and near the top", c.state === "speakers" && Boolean(c.urgent.noFinding) && byUrgency(c, makeCall({ urgent: { rev: 0, finding: { urgent: false, handOff: false, lines: [], handOffLines: [], at: "" } } })) < 0);
  mode = { who: 500, urgent: NOT_URGENT };
  c = await ask("both-down", () => undefined).catch(() => c);
  check("a person can ask again before the sides are known", c.urgent.finding?.urgent === false);
  c = await start("no-words", { job: "failed" }, true);
  check("no words: failed, and near the top", c.state === "failed" && byUrgency(c, makeCall({ urgent: { rev: 0, finding: { urgent: false, handOff: false, lines: [], handOffLines: [], at: "" } } })) < 0);
  const upload = savedTranscriptionCall("call.mp3", []).curl;
  check("the upload command shown names the audio type, or Sully refuses the file", upload.includes("audio=@call.mp3;type=audio/mpeg"), upload);

  // A hand-off needs a front-desk line, so it cannot count while nobody knows who is who.
  c = await start("hand-off", { urgent: { ...URGENT, hand_off: "yes", hand_off_lines: [4] } });
  check("sides not known: a hand-off does not count yet", c.urgent.finding?.urgent === true && c.urgent.finding.handOff === false);
  c = await store.updateCall("hand-off", (x) => changeSpeakers(x, all("caller").map((l) => (l.n === 4 ? { n: 4, who: "desk" as const } : l)), dana));
  check("it counts when a person says that the front desk speaks there", c.urgent.finding?.urgent === true && c.urgent.finding.handOff === true);

  // A recording that Sully did not delete.
  const deletes = () => sent.filter((s) => s.method === "DELETE").length;
  for (const [name, del] of [["500", 500], ["no answer", "down"]] as const) {
    c = await start(`del-${del}`, { del }, true);
    check(`delete at Sully, ${name}: the words are kept, and the job is remembered`, c.words.length > 0 && c.jobsAtSully?.length === 1, c.jobsAtSully);
    check(`delete at Sully, ${name}: not sent again on its own`, deletes() === 1);
    await refused(`trying again, ${name}: the person is told`, 502, () => deleteAtSully!(c.id, dana));
    check("and it is still remembered", (await store.getCall(c.id))!.jobsAtSully?.length === 1);
    mode = { del: del === "down" ? 404 : 204 };
    c = (await deleteAtSully?.(c.id, dana)) ?? c;
    check(`trying again, now it works (${mode.del}): nothing is left`, !c.jobsAtSully?.length && c.log.some((l) => l.what.includes("at Sully")));
  }
  c = await start("del-failed-job", { job: "failed", del: 500 }, true);
  check("a failed transcription that was not deleted is remembered too", c.state === "failed" && c.jobsAtSully?.length === 1);
  c = await start("del-ok", {}, true);
  check("a normal run leaves nothing at Sully", c.words.length > 0 && !c.jobsAtSully?.length && deletes() === 1);

  process.chdir(app);
  fs.rmSync(tmp, { recursive: true, force: true });
  done("sully");
}
void main().catch((err) => {
  console.error(err);
  done("sully");
  process.exit(1);
});
