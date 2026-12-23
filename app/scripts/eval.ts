/**
 * Runs the made-up calls through the same code as the app and compares every suggestion with the answer key.
 *
 *   npx tsx scripts/eval.ts practice --name practice-run-1            live M1 (needs your keys, about 10 cents)
 *   npx tsx scripts/eval.ts practice --name x --save-replies          also saves the replies for demo mode
 *   npx tsx scripts/eval.ts practice --name x --replay                saved replies, $0
 *
 * Writes eval/<name>.md and eval/<name>.json. Exit code 1 when the pass mark is missed.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { itemRequest, readItem, readUrgent, readWho, urgentRequest, whoRequest } from "../lib/assess";
import { evidence, linesFromWords } from "../lib/lines";
import { byUrgency, newReview } from "../lib/review";
import { askM1, type M1Request } from "../lib/sully";
import type { CallRecord, Checklist, Line, Status, Word } from "../lib/types";

const args = process.argv.slice(2);
const set = args[0];
const name = args[args.indexOf("--name") + 1];
const replay = args.includes("--replay");
const saveReplies = args.includes("--save-replies");
const root = path.join(process.cwd(), "test-data", set);
const checklists = JSON.parse(fs.readFileSync("config/checklists.json", "utf8")) as Checklist[];
const LABEL: Record<Status | "none", string> = { met: "Met", partly: "Partly met", not_met: "Not met", na: "Does not apply", none: "Needs a person" };

type Key = { items: Record<string, { status: Status; turns: number[] }>; urgent: { urgent: boolean; handOff: boolean } };
type Row = { call: string; item: string; key: Status; got: Status | "none"; why?: string; lines: number[]; nearby: number[]; shown: string[] };

let cost = 0;
let requests = 0;

/** Checked without the app's own code: the text must be the words Sully returned between those two times, in that order. */
function wordForWord(raw: Word[], e: { text: string; start: number; end: number }): boolean {
  return raw.filter((w) => w.start >= e.start && w.end <= e.end).map((w) => w.w).join(" ") === e.text;
}

async function runCall(slug: string) {
  const dir = path.join(root, slug);
  const read = (f: string) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
  const def = read("call.json") as { checklist: string; title: string };
  const key = read("key.json") as Key;
  const words = read("words.json") as Word[];
  const checklist = checklists.find((c) => c.id === def.checklist)!;
  const saved: Record<string, string> = replay ? read("replies.json") : {};
  const replies: Record<string, string> = {};
  const ask = async (body: M1Request, label: string) => {
    const hash = createHash("sha256").update(JSON.stringify(body)).digest("hex").slice(0, 24);
    if (replay) {
      if (!(hash in saved)) throw new Error(`No saved reply: ${slug} ${label}`);
      return saved[hash];
    }
    requests++;
    const { text, call } = await askM1(body, label);
    cost += call.cost ?? 0;
    replies[hash] = text;
    return text;
  };

  let lines: Line[] = linesFromWords(words);
  lines = readWho(await ask(whoRequest(words, lines), "who"), lines) ?? lines;
  const call = { ...newReview(checklist.items), words, lines, id: slug, createdAt: "", state: "ready" } as unknown as CallRecord;
  const [urgent, ...items] = await Promise.all([ask(urgentRequest(words, lines), "urgent"), ...checklist.items.map((i) => ask(itemRequest(words, lines, i), i.id))]);
  Object.assign(call.urgent, readUrgent(urgent, lines));
  const rows: Row[] = checklist.items.map((item, i) => {
    const res = readItem(items[i], item, lines);
    Object.assign(call.items[i], res);
    const s = "suggestion" in res ? res.suggestion : undefined;
    const shownLines = s ? [...s.lines, ...s.nearby] : [];
    return {
      call: slug,
      item: item.id,
      key: key.items[item.id].status,
      got: s?.status ?? "none",
      why: "noSuggestion" in res ? res.noSuggestion : s?.reason,
      lines: s?.lines ?? [],
      nearby: s?.nearby ?? [],
      shown: shownLines.map((n) => {
        const e = evidence(call, n)!;
        return `${wordForWord(words, e) ? "" : "WRONG "}${n} [${e.start.toFixed(1)}s ${e.who}${e.unclear ? ", unclear" : ""}] ${e.text}`;
      }),
    };
  });
  for (const n of [...(call.urgent.finding?.lines ?? []), ...(call.urgent.finding?.handOffLines ?? [])]) if (!wordForWord(words, evidence(call, n)!)) rows[0].shown.push("WRONG urgent line");
  if (saveReplies) fs.writeFileSync(path.join(dir, "replies.json"), `${JSON.stringify(replies, null, 2)}\n`);
  return { slug, call, rows, key, unclear: lines.filter((l) => l.unclear).length };
}

async function main() {
  const slugs = fs.readdirSync(root).sort();
  const done = [];
  for (const s of slugs) done.push(await runCall(s));
  const rows = done.flatMap((d) => d.rows);
  const agree = rows.filter((r) => r.key === r.got);
  const keyedNot = rows.filter((r) => r.key === "not_met");
  const falseMet = keyedNot.filter((r) => r.got === "met");
  const badEvidence = rows.flatMap((r) => r.shown).filter((x) => x.startsWith("WRONG"));
  const order = [...done].map((d) => d.call).sort(byUrgency);
  const mustBeTop = done.filter((d) => d.key.urgent.urgent && !d.key.urgent.handOff);
  const flagged = done.filter((d) => d.call.urgent.finding?.urgent && !d.call.urgent.finding.handOff).length;
  // At the top: marked "Tell someone now", and nothing without that mark is above it.
  const notTop = mustBeTop.filter((d) => !(d.call.urgent.finding?.urgent && !d.call.urgent.finding.handOff && order.indexOf(d.call) < flagged));
  const falseAlarm = done.filter((d) => !d.key.urgent.urgent && d.call.urgent.finding?.urgent !== false);
  const pct = (a: number, b: number) => `${a} of ${b} (${((100 * a) / b).toFixed(1)} percent)`;
  const pass = badEvidence.length === 0 && agree.length / rows.length >= 0.9 && falseMet.length / keyedNot.length <= 0.05 && falseMet.every((r) => r.lines.length > 0) && notTop.length === 0;

  const md = [
    `# ${name}`,
    "",
    `Set: ${set}, ${slugs.length} calls, ${rows.length} items. ${replay ? "Saved replies, nothing sent." : `Live, ${requests} M1 requests, $${cost.toFixed(4)}.`} ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC.`,
    "",
    `**${set === "setup" ? "Not scored against the mark" : pass ? "Meets the mark" : "Misses the mark"}** (the last row of the mark, on drafts, is tested in the app: see docs/TESTING.md)`,
    "",
    "| Measure | Result | Mark |",
    "|---|---|---|",
    `| Shown evidence that is not word for word in the transcript at that time | ${badEvidence.length} of ${rows.flatMap((r) => r.shown).length} lines | 0 |`,
    `| Suggestions that agree with the key | ${pct(agree.length, rows.length)} | at least 90 percent |`,
    `| Keyed "not met", suggested "met" | ${pct(falseMet.length, keyedNot.length)} | at most 5 percent |`,
    `| Urgent calls with no hand-off that are not at the top | ${notTop.length} of ${mustBeTop.length} | 0 |`,
    `| Needs a person (counted as not agreeing) | ${rows.filter((r) => r.got === "none").length} | |`,
    `| Calls with nothing urgent in the key that M1 marked urgent | ${falseAlarm.length} | |`,
    "",
    "## Items that differ from the key",
    "",
    ...(agree.length === rows.length ? ["None."] : rows.filter((r) => r.key !== r.got).flatMap((r) => [`- **${r.call}, ${r.item}**: key ${LABEL[r.key]}, suggested ${LABEL[r.got]}. ${r.why ?? ""}`, ...r.shown.map((x) => `  - ${x}`)])),
    "",
    "## Tell someone now",
    "",
    ...done.map((d) => {
      const f = d.call.urgent.finding;
      return `- ${d.slug}: key ${d.key.urgent.urgent ? (d.key.urgent.handOff ? "urgent, handed off" : "urgent, no hand-off") : "nothing urgent"}. M1: ${f ? (f.urgent ? (f.handOff ? "urgent, handed off" : "urgent, no hand-off") : "nothing urgent") : `no finding (${d.call.urgent.noFinding})`}. Place in the list: ${order.indexOf(d.call) + 1} of ${done.length}. ${d.unclear} of ${d.call.lines.length} lines have an unclear speaker.`;
    }),
    "",
  ].join("\n");
  fs.mkdirSync("eval", { recursive: true });
  fs.writeFileSync(`eval/${name}.md`, md);
  fs.writeFileSync(`eval/${name}.json`, `${JSON.stringify({ name, set, replay, requests, cost, pass, rows, lines: Object.fromEntries(done.map((d) => [d.slug, d.call.lines.map((l) => `${l.n} ${l.who}${l.unclear ? "?" : ""}: ${evidence(d.call, l.n)!.text}`)])) }, null, 1)}\n`);
  console.log(md);
  if (set !== "setup" && !pass) process.exitCode = 1;
}
void main();
