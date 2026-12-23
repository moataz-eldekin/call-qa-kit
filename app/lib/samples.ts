/** The 8 made-up calls in test-data/practice, with the words and the M1 replies that were saved from a live run. */
import { promises as fs } from "node:fs";
import path from "node:path";
import { TEST_DATA_DIR } from "./config";
import type { Word } from "./types";

const DIR = path.join(TEST_DATA_DIR, "practice");
export type Sample = { slug: string; title: string; about: string; checklist: string; line: "clear" | "phone" | "noisy"; seconds: number };

const read = async <T>(slug: string, file: string): Promise<T | undefined> => {
  if (!/^[a-z0-9-]+$/.test(slug)) return undefined;
  try {
    return JSON.parse(await fs.readFile(path.join(DIR, slug, file), "utf8")) as T;
  } catch {
    return undefined;
  }
};

export async function getSample(slug: string): Promise<Sample | undefined> {
  const [c, words] = await Promise.all([read<Sample>(slug, "call.json"), sampleWords(slug)]);
  return c && words ? { slug, title: c.title, about: c.about, checklist: c.checklist, line: c.line, seconds: Math.round(words[words.length - 1].end) } : undefined;
}
export async function listSamples(): Promise<Sample[]> {
  const all = await Promise.all((await fs.readdir(DIR)).sort().map(getSample));
  return all.filter((s): s is Sample => Boolean(s));
}
export const sampleWords = (slug: string) => read<Word[]>(slug, "words.json");
/** Saved M1 replies, by the hash of the whole request: a reply is used only for the exact request it answered. */
export const sampleReplies = async (slug: string) => (await read<Record<string, string>>(slug, "replies.json")) ?? {};
export const sampleAudio = (slug: string): Promise<Buffer | undefined> => (/^[a-z0-9-]+$/.test(slug) ? fs.readFile(path.join(DIR, slug, "call.mp3")).catch(() => undefined) : Promise.resolve(undefined));
