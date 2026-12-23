/**
 * "Tell someone now" on every practice call, twice: with the sides from the last practice run, and as if nobody knew who is who.
 *
 *   npx tsx scripts/urgent.ts                 live M1 (needs your keys, 16 requests, about 2 cents)
 *   npx tsx scripts/urgent.ts data/calls/x.json     calls saved by the app, without the sides
 *
 * Writes eval/urgent-check.md. Without a side a hand-off never counts, so only "urgent or not" is compared with the key.
 */
import fs from "node:fs";
import { readUrgent, readWho, urgentRequest } from "../lib/assess";
import { linesFromWords } from "../lib/lines";
import { askM1 } from "../lib/sully";
import type { CallRecord, Word } from "../lib/types";

let cost = 0;
async function once(words: Word[], lines: CallRecord["lines"], sides: boolean): Promise<string> {
  const { text, call } = await askM1(urgentRequest(words, lines, sides), "urgent");
  cost += call.cost ?? 0;
  const res = readUrgent(text, lines, sides);
  if ("noFinding" in res) return `needs a person (${res.noFinding} ${text.replace(/\s+/g, " ").slice(0, 400)})`;
  const f = res.finding;
  return f.urgent ? `urgent, lines ${f.lines.join(", ")}${f.handOff ? ", handed off" : ""}` : "nothing urgent";
}

async function practiceCall(slug: string) {
  const read = (f: string) => JSON.parse(fs.readFileSync(`test-data/practice/${slug}/${f}`, "utf8"));
  const words = read("words.json") as Word[];
  const plain = linesFromWords(words);
  const replies = Object.values(read("replies.json") as Record<string, string>);
  const withSides = replies.map((r) => readWho(r, plain)).find(Boolean)!;
  const known = await once(words, withSides, true);
  const unknown = await once(words, plain, false);
  const key = read("key.json").urgent.urgent as boolean;
  const right = (got: string) => (key ? got.startsWith("urgent") : got === "nothing urgent");
  return { slug, key, known, unknown, ok: [right(known), right(unknown)] };
}

async function main() {
  const files = process.argv.slice(2);
  for (const file of files) {
    const c = JSON.parse(fs.readFileSync(file, "utf8")) as CallRecord;
    console.log(`${c.title}: ${await once(c.words, linesFromWords(c.words), false)}`);
  }
  if (files.length) return console.log(`$${cost.toFixed(4)}`);
  const rows = await Promise.all(fs.readdirSync("test-data/practice").sort().map(practiceCall));
  const md = [
    "# Tell someone now, with and without the sides",
    "",
    `Practice set, 8 calls, 16 live M1 requests, $${cost.toFixed(4)}. ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC.`,
    "",
    `As the key says: ${rows.filter((r) => r.ok[0]).length} of 8 with the sides, ${rows.filter((r) => r.ok[1]).length} of 8 without.`,
    "",
    "| Call | Key | With the sides | Nobody knows who is who |",
    "|---|---|---|---|",
    ...rows.map((r) => `| ${r.slug} | ${r.key ? "urgent" : "nothing urgent"} | ${r.known} | ${r.unknown} |`),
    "",
  ].join("\n");
  fs.writeFileSync("eval/urgent-check.md", md);
  console.log(md);
}
void main();
