/**
 * How often the "who speaks" label is wrong, and how often a wrong label has no mark. $0: it reads saved runs only.
 *
 *   npx tsx scripts/speakers.ts          writes eval/speakers.md
 *
 * The truth is the script of the call. Lines that cannot be matched to the script are counted apart.
 */
import fs from "node:fs";
import { linesFromWords } from "../lib/lines";
import type { Line, Word } from "../lib/types";

const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const read = (f: string) => JSON.parse(fs.readFileSync(f, "utf8"));

/** Who says each transcript word in the script, by the longest common run of words (LCS). */
function truth(words: Word[], turns: { who: string; text: string }[]): (string | undefined)[] {
  const b = turns.flatMap((t) => t.text.split(/\s+/).map((w) => ({ w: plain(w), who: t.who }))).filter((x) => x.w);
  const a = words.map((w) => plain(w.w));
  const t = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) t[i][j] = a[i] && a[i] === b[j].w ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  const out: (string | undefined)[] = a.map(() => undefined);
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    if (a[i] && a[i] === b[j].w && t[i][j] === t[i + 1][j + 1] + 1) out[i++] = b[j++].who;
    else if (t[i + 1][j] >= t[i][j + 1]) i++;
    else j++;
  }
  return out;
}
function whoOf(l: Line, t: (string | undefined)[]): string | undefined {
  const c: Record<string, number> = {};
  for (let i = l.from; i < l.to; i++) if (t[i]) c[t[i]!] = (c[t[i]!] ?? 0) + 1;
  return Object.keys(c).sort((x, y) => c[y] - c[x])[0];
}

const md = ["# Who speaks", "", "Made by `scripts/speakers.ts` from saved runs. Nothing was sent.", "", "The mark on lines of one or two words was added after both runs. \"Before\" is without it.", "", "| Call | Voices that Sully heard | Lines checked | Marked as unclear | Wrong speaker | Wrong, with no mark, before | Wrong, with no mark, now | Lines not matched to the script |", "|---|---|---|---|---|---|---|---|"];
for (const set of ["practice", "held-back"]) {
  const sum = [0, 0, 0, 0, 0, 0];
  const run = read(`eval/${set}-run${set === "practice" ? "-1" : ""}.json`);
  for (const slug of fs.readdirSync(`test-data/${set}`).sort()) {
    const dir = `test-data/${set}/${slug}`;
    const words = read(`${dir}/words.json`) as Word[];
    const t = truth(words, read(`${dir}/call.json`).turns);
    const saved = run.lines[slug] as string[]; // "12 desk?: ..." is line 12, front desk, unclear
    const lines = linesFromWords(words).map((l, i): Line => {
      const m = /^(\d+) (\w+)(\?)?:/.exec(saved[i])!;
      if (Number(m[1]) !== l.n) throw new Error(`${slug}: the saved lines do not match`);
      // The mark on lines of one or two words was added after both runs, so it is worked out here.
      return { ...l, who: m[2] as Line["who"], unclear: m[3] || l.to - l.from <= 2 ? "marked" : undefined };
    });
    const known = lines.filter((l) => whoOf(l, t));
    const wrong = known.filter((l) => whoOf(l, t) !== l.who);
    const before = wrong.filter((l) => !/^\d+ \w+\?:/.test(saved[l.n - 1]));
    const row = [known.length, known.filter((l) => l.unclear).length, wrong.length, before.length, wrong.filter((l) => !l.unclear).length, lines.length - known.length];
    row.forEach((n, i) => (sum[i] += n));
    md.push(`| ${slug} | ${new Set(words.map((w) => w.s)).size} | ${row.join(" | ")} |`);
    for (const l of wrong) console.log(slug, l.n, l.who, l.unclear ? "marked" : "NOT MARKED", words.slice(l.from, l.to).map((w) => w.w).join(" "));
  }
  md.push(`| **All ${set}** | | ${sum.join(" | ")} |`);
}
fs.writeFileSync("eval/speakers.md", `${md.join("\n")}\n`);
console.log(md.join("\n"));
