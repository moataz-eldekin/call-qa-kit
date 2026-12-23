/** Lines, evidence, and what the code accepts from M1. Run: npx tsx tests/evidence.ts */
import { readItem, readUrgent, readWho, script } from "../lib/assess";
import { evidence, linesFromWords } from "../lib/lines";
import type { Suggestion, Word } from "../lib/types";
import { sniffAudio } from "../lib/upload";
import { check, done, same } from "./harness";
import { items, makeCall, talk } from "./fixtures";

const call = makeCall();
const L = call.lines;

// Every word is in exactly one line, in order, whatever the words are.
let seed = 7;
const rnd = (n: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
for (let t = 0; t < 200; t++) {
  const ws: Word[] = Array.from({ length: 1 + rnd(60) }, (_, i) => ({ w: ["yes", "Dr.", "ok.", "is", "Is", "why?", "9:40", "p.m.", "No!"][rnd(9)], s: rnd(3), c: rnd(100) / 100, start: i, end: i + 0.9 }));
  const lines = linesFromWords(ws);
  const ok = lines[0].from === 0 && lines[lines.length - 1].to === ws.length && lines.every((l, i) => l.n === i + 1 && l.to > l.from && (i === 0 || l.from === lines[i - 1].to) && ws.slice(l.from, l.to).every((w) => w.s === l.voice));
  const exact = lines.every((l) => {
    const e = evidence({ words: ws, lines }, l.n)!;
    return e.text === ws.filter((w) => w.start >= e.start && w.end <= e.end).map((w) => w.w).join(" ");
  });
  check(`random transcript ${t}`, ok && exact);
}
same("no words give no lines", linesFromWords([]), []);
check("a line that does not exist gives nothing", evidence(call, 99) === undefined && evidence(call, 0) === undefined);
check("unsure words are marked", evidence({ ...call, words: talk.map((w, i) => (i === 0 ? { ...w, c: 0.3 } : w)) }, 1)!.words[0].unsure);
check("the script has every line once", script(talk, L).split("\n").length === L.length);

// One checklist item.
const thing = (n: number, found: string, lines: unknown) => ({ thing: n, said: "", found, lines });
const reply = (over: object) => JSON.stringify({ condition: "", applies: "yes", applies_lines: [], things: [thing(1, "yes", [1]), thing(2, "yes", [2])], nearby: [], answer: "met", reason: "The clinic and the person are named.", ...over });
const got = (r: string, item = items[0]) => readItem(r, item, L);
const sug = (r: string, item = items[0]) => (got(r, item) as { suggestion?: Suggestion }).suggestion;
const none = (name: string, r: string, item = items[0]) => check(`no suggestion: ${name}`, "noSuggestion" in got(r, item), got(r, item));

same("met", [sug(reply({}))?.status, sug(reply({}))?.lines], ["met", [1, 2]]);
same("partly met", sug(reply({ things: [thing(1, "yes", [1]), thing(2, "no", [])], answer: "partly met", nearby: [3] }))?.status, "partly");
const nm = sug(reply({ things: [thing(1, "no", []), thing(2, "no", [])], answer: "not met", nearby: [2, 1], reason: "The agent failed to say it." }));
same("not met keeps the nearby lines", [nm?.status, nm?.nearby, nm?.lines], ["not_met", [1, 2], []]);
check("not met never keeps M1's reason", nm?.reason === undefined);
same("does not apply", sug(reply({ applies: "no", applies_lines: [3], answer: "does not apply" }))?.status, "na");
same("code fences are fine", sug("```json\n" + reply({}) + "\n```")?.status, "met");
none("not JSON", "Sure! The item is met.");
none("empty", "");
none("a list", "[]");
none("a line that does not exist", reply({ things: [thing(1, "yes", [1]), thing(2, "yes", [99])] }));
none("a line number as text", reply({ things: [thing(1, "yes", ["1"]), thing(2, "yes", [2])] }));
none("a line number with a half", reply({ things: [thing(1, "yes", [1.5]), thing(2, "yes", [2])] }));
none("lines that are not a list", reply({ things: [thing(1, "yes", "1"), thing(2, "yes", [2])] }));
none("a nearby line that does not exist", reply({ nearby: [0] }));
none("found, but no line", reply({ things: [thing(1, "yes", []), thing(2, "yes", [2])] }));
none("one thing is missing", reply({ things: [thing(1, "yes", [1])] }));
none("one thing answered twice", reply({ things: [thing(1, "yes", [1]), thing(1, "no", []), thing(2, "yes", [2])] }));
none("found is maybe", reply({ things: [thing(1, "maybe", [1]), thing(2, "yes", [2])] }));
none("the answer is better than its own check", reply({ things: [thing(1, "yes", [1]), thing(2, "no", [])], answer: "met" }));
none("the answer is worse than its own check", reply({ answer: "not met" }));
none("an unknown answer", reply({ answer: "excellent" }));
none("applies is missing", reply({ applies: undefined }));
none("does not apply, with no line", reply({ applies: "no", applies_lines: [], answer: "does not apply" }));
none("does not apply, but the answer is met", reply({ applies: "no", applies_lines: [1], answer: "met" }));
none("does not apply on an item that always applies", JSON.stringify({ applies: "no", applies_lines: [1], things: [], answer: "does not apply" }), items[1]);
for (const r of ['She says "call me" at the end.', "She says \u201ccall me\u201d.", "She says 'call me'.", "x".repeat(300), ""]) check(`the reason is dropped: ${r.slice(0, 20)}`, sug(reply({ reason: r }))?.reason === undefined);
check("an apostrophe in the reason is fine", sug(reply({ reason: "It's the caller's own number." }))?.reason !== undefined);
check("no long dashes in the reason", !/[\u2013\u2014]/.test(sug(reply({ reason: "Named \u2014 twice." }))!.reason!));

// Tell someone now.
const desk = L.find((l) => l.who === "desk")!.n;
const caller = L.find((l) => l.who === "caller")!.n;
const urgent = (over: object) => readUrgent(JSON.stringify({ said: "", urgent: "yes", lines: [caller], hand_off: "no", hand_off_lines: [], reason: "" , ...over }), L);
const finding = (over: object) => (urgent(over) as { finding?: { urgent: boolean; handOff: boolean } }).finding;
same("urgent, no hand-off", [finding({})?.urgent, finding({})?.handOff], [true, false]);
check("a hand-off with a front-desk line counts", finding({ hand_off: "yes", hand_off_lines: [desk] })!.handOff);
check("a hand-off with only a caller line does not count", !finding({ hand_off: "yes", hand_off_lines: [caller] })!.handOff);
check("a hand-off with no line does not count", !finding({ hand_off: "yes", hand_off_lines: [] })!.handOff);
check("nothing urgent", finding({ urgent: "no", lines: [] })!.urgent === false);
for (const [name, over] of Object.entries({ "no line": { lines: [] }, "a line that does not exist": { lines: [77] }, "a hand-off line that does not exist": { hand_off: "yes", hand_off_lines: [77] }, maybe: { urgent: "maybe" }, "no hand_off": { hand_off: null }, "nothing urgent, but with urgent lines": { urgent: "no" } })) check(`urgent, not accepted: ${name}`, "noFinding" in urgent(over));
check("urgent, not JSON", "noFinding" in readUrgent("no", L));

// Who speaks.
const all = (f: (n: number) => string) => JSON.stringify({ lines: L.map((l) => [l.n, f(l.n)]) });
const truth = (n: number) => L[n - 1].who;
const plain = readWho(all(truth), L)!;
check("the voices and M1 agree: only lines of one or two words are marked", plain.every((l) => Boolean(l.unclear) === l.to - l.from <= 2 && l.who === truth(l.n)));
const odd = readWho(all((n) => (n === 6 ? "desk" : truth(n))), L)!;
check("where they differ, the line is marked", Boolean(odd[5].unclear?.includes("different people")) && !odd[0].unclear);
check("both voices are mostly the front desk: every line is marked", readWho(all((n) => (n === 3 ? "desk" : truth(n))), L)!.every((l) => l.unclear));
check("a line that M1 left out is marked", Boolean(readWho(JSON.stringify({ lines: L.slice(1).map((l) => [l.n, l.who]) }), L)![0].unclear));
check("two answers for one line: neither counts", Boolean(readWho(JSON.stringify({ lines: [...L.map((l) => [l.n, l.who]), [1, "caller"]] }), L)![0].unclear));
check("one voice: every line is marked", readWho(all(truth), L.map((l) => ({ ...l, voice: 0 })))!.every((l) => l.unclear));
check("nobody is the caller: a person decides", readWho(all(() => "desk"), L) === undefined);
check("not JSON: a person decides", readWho("hello", L) === undefined);

// Files.
const b = (s: string) => Buffer.from(s, "latin1");
same("wav", (sniffAudio(b("RIFF1234WAVEfmt ")) as { ext: string }).ext, "wav");
same("mp3 with a tag", (sniffAudio(b("ID3\x04")) as { ext: string }).ext, "mp3");
same("mp3 without a tag", (sniffAudio(Buffer.from([0xff, 0xfb, 0x90, 0])) as { ext: string }).ext, "mp3");
same("webm", (sniffAudio(Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 1])) as { ext: string }).ext, "webm");
same("m4a", sniffAudio(b("\0\0\0 ftypM4A ")), "m4a");
check("a text file and an empty file are not audio", sniffAudio(b("hello there")) === undefined && sniffAudio(Buffer.alloc(0)) === undefined);
done("evidence");
