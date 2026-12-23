/**
 * From Sully's words to numbered lines, and back. Plain code, used by the server and the browser.
 *
 * Every line shown in the app as evidence goes through `evidence()`: it takes a line number and reads the words, the time and
 * the marks from the transcript itself. No text that M1 wrote is ever shown as something said on the call.
 */
import type { Line, Who, Word } from "./types";

/** Words that Sully was less sure of than this are marked. */
export const UNSURE_BELOW = 0.6;

const TITLE = /^(mr|mrs|ms|dr|st)\.$/i;

/** A new line starts when the voice changes or a sentence ends. The voice's role is filled in later. */
export function linesFromWords(words: Word[]): Line[] {
  const lines: Line[] = [];
  let from = 0;
  for (let i = 0; i < words.length; i++) {
    const last = i === words.length - 1;
    const voiceChanges = !last && words[i + 1].s !== words[i].s;
    const sentenceEnds = /[.?!]["')\]]*$/.test(words[i].w) && !TITLE.test(words[i].w) && !(!last && /^[a-z]/.test(words[i + 1].w));
    if (last || voiceChanges || sentenceEnds) {
      lines.push({ n: lines.length + 1, from, to: i + 1, voice: words[from].s, who: "other" });
      from = i + 1;
    }
  }
  return lines;
}

export type Evidence = {
  n: number;
  who: Who;
  voice: number;
  /** The exact words of the transcript. `unsure` marks the words Sully was not sure of. */
  words: { w: string; unsure: boolean }[];
  text: string;
  start: number;
  end: number;
  unclear?: string;
};

/** One line, read from the transcript. Undefined when the line does not exist. */
export function evidence(call: { words: Word[]; lines: Line[] }, n: number): Evidence | undefined {
  const line = call.lines.find((l) => l.n === n);
  if (!line) return undefined;
  const ws = call.words.slice(line.from, line.to);
  if (!ws.length) return undefined;
  return {
    n,
    who: line.who,
    voice: line.voice,
    words: ws.map((w) => ({ w: w.w, unsure: w.c !== undefined && w.c < UNSURE_BELOW })),
    text: ws.map((w) => w.w).join(" "),
    start: ws[0].start,
    end: ws[ws.length - 1].end,
    unclear: line.fixedBy ? undefined : line.unclear,
  };
}

export const WHO_LABELS: Record<Who, string> = { desk: "Front desk", caller: "Caller", other: "Someone else" };

/** Who speaks, or only the number of the voice while nobody has said who is who. */
export const speaker = (call: { whoBy?: string }, e: Pick<Evidence, "who" | "voice">): string => (call.whoBy ? WHO_LABELS[e.who] : `Voice ${e.voice + 1}`);

export function clock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}

export function callSeconds(words: Word[]): number {
  return words.length ? words[words.length - 1].end : 0;
}
