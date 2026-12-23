/** The files that ship with the kit: keys, saved words and replies, and the wording of the app and the docs. Run: npx tsx tests/samples.ts */
import fs from "node:fs";
import path from "node:path";
import type { Checklist, Word } from "../lib/types";
import { check, done } from "./harness";

const lists = JSON.parse(fs.readFileSync("config/checklists.json", "utf8")) as Checklist[];
for (const set of ["practice", "held-back"])
  for (const slug of fs.readdirSync(`test-data/${set}`)) {
    const read = (f: string) => JSON.parse(fs.readFileSync(`test-data/${set}/${slug}/${f}`, "utf8"));
    const call = read("call.json");
    const key = read("key.json");
    const list = lists.find((l) => l.id === call.checklist)!;
    check(`${slug}: every item is keyed`, list.items.every((i) => key.items[i.id]) && Object.keys(key.items).length === list.items.length);
    if (!fs.existsSync(`test-data/${set}/${slug}/words.json`)) continue; // held-back calls are transcribed at the end
    const words = read("words.json") as Word[];
    const seconds = words[words.length - 1].end;
    check(`${slug}: 45 to 100 seconds`, seconds >= 45 && seconds <= 100, seconds);
    check(`${slug}: the times go forward`, words.every((w, i) => w.end >= w.start && (i === 0 || w.start >= words[i - 1].start)));
  }

// Wording rules for everything a person reads.
const files: string[] = [];
const walk = (dir: string) => {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, f.name);
    if (f.isDirectory()) {
      if (!["node_modules", ".next", "data", "docs-sully", "eval", "screenshots", ".git"].includes(f.name)) walk(p);
    } else if (/\.(ts|tsx|md|json|py)$/.test(f.name) && !/^(package-lock|words|replies|next-env)/.test(f.name) && p !== path.join("tests", "samples.ts")) files.push(p);
  }
};
walk("..");
check("files found", files.length > 60, files.length);
for (const f of files) {
  const text = fs.readFileSync(f, "utf8");
  check(`${f}: no long dashes`, !/[\u2013\u2014]/.test(text));
  check(`${f}: the name is Sully`, !/Sully\.ai/.test(text.replace(/https?:\/\/\S+/g, "")));
  if (!f.includes(`${path.sep}tests${path.sep}`)) check(`${f}: features are not called agents or employees`, !/\bAI employees?\b|\bagents?\b/i.test(text.replace(/AI coding agents?|coding agents?|AGENTS\.md|"agents" or "AI employees"/gi, "")));
}
done("samples");
