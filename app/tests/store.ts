/** The store and the runs, in a scratch folder with no keys. Nothing is sent. Run: npx tsx tests/store.ts */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { check, done, refused, same } from "./harness";
import { dana, makeCall } from "./fixtures";

async function main() {
  const app = process.cwd();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "callqa-test-"));
  fs.symlinkSync(path.join(app, "config"), path.join(tmp, "config"));
  fs.symlinkSync(path.join(app, "test-data"), path.join(tmp, "test-data"));
  process.chdir(tmp);
  for (const k of ["SULLY_API_KEY", "SULLY_ACCOUNT_ID", "ADMIN_EMAIL", "ADMIN_PASSWORD"]) delete process.env[k];
  console.warn = () => undefined;
  const store = await import("../lib/store");
  const { beginRun, runCall, askAgain, confirmItem, answerUrgent, changeSpeakers, finishReview } = await import("../lib/pipeline");
  const { newReview, isFinal } = await import("../lib/review");
  const samples = await import("../lib/samples");

  // Many saves at the same time: none is lost.
  const many = Array.from({ length: 40 }, (_, i) => ({ id: `i${i}`, question: "q", met: ["m"], na: "" }));
  await store.addCall(makeCall({ id: "many", checklist: { id: "l", name: "l", items: many, rev: 1 }, ...newReview(many) }));
  await Promise.all(many.map((m) => store.updateCall("many", (c) => confirmItem(c, m.id, { status: "met", note: m.id, rev: 0 }, dana))));
  check("40 saves together, 40 kept", (await store.getCall("many"))!.items.every((i) => i.decision?.note === i.itemId));
  const race = await Promise.allSettled(Array.from({ length: 20 }, (_, i) => store.updateCall("many", (c) => confirmItem(c, "i0", { status: "na", note: `r${i}`, rev: 1 }, dana))));
  same("20 saves of one item: one wins, 19 are told", race.filter((r) => r.status === "fulfilled").length, 1);
  const before = JSON.stringify(await store.getCall("many"));
  await refused("a refused change", 409, () => store.updateCall("many", (c) => ((c.title = "changed"), finishReview(c, dana))));
  check("a refused change writes nothing", JSON.stringify(await store.getCall("many")) === before);
  await refused("a call that does not exist", 404, () => store.updateCall("nope", () => undefined));
  await refused("an id that is a path", 404, () => store.updateCall("../accounts", () => undefined));
  check("reading an id that is a path", (await store.getCall("../accounts")) === undefined && (await store.readAudio("../accounts.json")) === undefined);

  // Every sample, from the start to a finished review, with the saved replies.
  const all = await samples.listSamples();
  same("8 samples", all.length, 8);
  for (const s of all) {
    const list = (await store.getChecklist(s.checklist))!;
    const id = `s-${s.slug}`;
    const call = makeCall({ id, sample: s.slug, source: "sample", replay: true, words: [], lines: [], whoBy: undefined, checklist: list, ...newReview(list.items) });
    const run = beginRun(call);
    await store.addCall(call);
    await runCall(id, run);
    let c = (await store.getCall(id))!;
    check(`${s.slug}: every item has a suggestion`, c.state === "ready" && !c.run && !c.error && c.items.every((i) => i.suggestion) && Boolean(c.urgent.finding), c.items.filter((i) => !i.suggestion));
    check(`${s.slug}: 1 transcription, who speaks, urgent words and every item are listed, nothing was sent, $0`, c.calls.length === 1 + 2 + c.items.length && c.calls.every((x) => x.demo && x.cost === 0), c.calls.length);
    for (const i of c.items) c = await store.updateCall(id, (x) => confirmItem(x, i.itemId, { status: i.suggestion!.status, note: "", rev: i.rev }, dana));
    c = await store.updateCall(id, (x) => answerUrgent(x, { answer: "not_urgent", note: "", rev: x.urgent.rev }, dana));
    check(`${s.slug}: a draft until Finish`, !isFinal(c));
    check(`${s.slug}: final after Finish`, isFinal(await store.updateCall(id, (x) => finishReview(x, dana))));
  }

  // A person decides while M1 is reading, and a run that is no longer the current one.
  const s = all[0];
  const list = (await store.getChecklist(s.checklist))!;
  const fresh = (id: string) => makeCall({ id, sample: s.slug, source: "sample", replay: true, words: [], lines: [], whoBy: undefined, checklist: list, ...newReview(list.items) });
  const a = fresh("person-first");
  const ra = beginRun(a);
  a.items[0].decision = { status: "not_met", note: "mine", by: "Dana", at: "", agreed: false };
  await store.addCall(a);
  await runCall("person-first", ra);
  same("the person's answer stays", (await store.getCall("person-first"))!.items[0].decision?.note, "mine");
  const b = fresh("old-run");
  beginRun(b);
  await store.addCall(b);
  await runCall("old-run", "another-run");
  const old = (await store.getCall("old-run"))!;
  check("results of an old run are thrown away", !old.words.length && old.items.every((i) => !i.suggestion));
  await refused("two runs at the same time", 409, () => store.updateCall("old-run", (c) => void askAgain(c, dana)));

  // Changed speakers have no saved reply: every item goes to a person, with the reason.
  await store.updateCall("s-" + s.slug, (c) => changeSpeakers(c, [{ n: 1, who: "caller" }], dana));
  let run = "";
  await store.updateCall("s-" + s.slug, (c) => void (run = askAgain(c, dana)));
  await runCall("s-" + s.slug, run);
  const again = (await store.getCall("s-" + s.slug))!;
  check("no saved reply: needs a person", again.state === "ready" && again.items.every((i) => !i.suggestion && i.noSuggestion?.includes("No saved reply")) && Boolean(again.urgent.noFinding));

  // An uploaded recording with no keys fails with a clear message, and keeps the recording.
  const up = makeCall({ id: "upload", words: [], lines: [], whoBy: undefined, audio: { file: "upload.mp3", mime: "audio/mpeg", bytes: 3 } });
  const ru = beginRun(up);
  await store.addCall(up, Buffer.from("abc"));
  await runCall("upload", ru);
  const failed = (await store.getCall("upload"))!;
  check("a failed transcription is shown, not hidden", failed.state === "failed" && failed.error?.title === "Needs your Sully keys" && !failed.run);
  await refused("the only copy of a call is not deleted by mistake", 409, () => store.deleteAudio("upload", "Dana"));
  await store.deleteCall("upload");
  check("deleting a call deletes its recording", (await store.getCall("upload")) === undefined && (await store.readAudio("upload.mp3")) === undefined);

  // Checklists and accounts.
  const l0 = (await store.listChecklists())[0];
  const saved = await store.saveChecklist(l0.id, l0.rev, { name: "New name", items: l0.items }, "Dana");
  same("the number goes up", saved.rev, l0.rev + 1);
  await refused("a second save from an old copy", 409, () => store.saveChecklist(l0.id, l0.rev, { name: "Other", items: l0.items }, "Sam"));
  same("the first save stays", (await store.getChecklist(l0.id))!.name, "New name");
  check("a call keeps its own checklist", (await store.getCall("person-first"))!.checklist.name !== "New name");
  for (const l of (await store.listChecklists()).slice(1)) await store.deleteChecklist(l.id);
  await refused("the last checklist stays", 409, () => store.deleteChecklist(l0.id));
  const users = await store.listUsers();
  check("password hashes never leave the store", !JSON.stringify(users).includes("scrypt"));
  await refused("one account per email", 409, () => store.createUser({ name: "X", email: "maya@example.com", role: "staff" }, "password1"));
  await refused("the admin cannot be removed", 409, () => store.deleteUser(users.find((x) => x.role === "admin")!.id));

  process.chdir(app);
  fs.rmSync(tmp, { recursive: true, force: true });
  done("store");
}
void main();
