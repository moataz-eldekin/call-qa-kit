/**
 * Transcribes the made-up calls once with Sully Transcription and saves the words next to the audio (words.json).
 * Every later run reads the saved words. Costs about half a cent a call.
 *
 *   npx tsx scripts/transcribe.ts setup | practice | held-back
 */
import fs from "node:fs";
import path from "node:path";
import { transcribe } from "../lib/sully";

async function main() {
  const set = process.argv[2];
  const root = path.join(process.cwd(), "test-data", set);
  let cost = 0;
  for (const slug of fs.readdirSync(root).sort()) {
    const out = path.join(root, slug, "words.json");
    if (fs.existsSync(out)) continue;
    const { words, calls } = await transcribe(fs.readFileSync(path.join(root, slug, "call.mp3")), `${slug}.mp3`, "audio/mpeg", 240_000);
    fs.writeFileSync(out, `[\n${words.map((w) => JSON.stringify(w)).join(",\n")}\n]\n`);
    cost += calls[0].cost ?? 0;
    console.log(slug, words.length, "words, voices", [...new Set(words.map((w) => w.s))].join(","), calls.map((c) => `${c.method} ${c.status}`).join(" "));
  }
  console.log(`cost $${cost.toFixed(4)}`);
}
void main();
