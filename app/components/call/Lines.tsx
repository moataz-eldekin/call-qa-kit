"use client";

import { Play } from "lucide-react";
import { clock, evidence, speaker, type Evidence } from "@/lib/lines";
import type { CallRecord } from "@/lib/types";

export type PlayFn = (start: number, end: number, n: number) => void;

const TONE = { desk: "bg-sage", caller: "bg-sky", other: "bg-fog" };

export function WhoChip({ call, e }: { call: CallRecord; e: Evidence }) {
  return <span className={`shrink-0 rounded-[30px] px-2.5 py-0.5 text-[12px] font-medium ${call.whoBy ? TONE[e.who] : "bg-fog"}`}>{speaker(call, e)}</span>;
}

/** The exact words of a line. Words that Sully was not sure of have a dotted line under them. */
export function Words({ e }: { e: Evidence }) {
  return (
    <>
      {e.words.map((w, i) => (
        <span key={i}>
          {i ? " " : ""}
          {w.unsure ? (
            <span className="underline decoration-dotted decoration-2 underline-offset-4" title="Sully was not sure of this word">
              {w.w}
              <span className="sr-only"> (unsure word)</span>
            </span>
          ) : (
            w.w
          )}
        </span>
      ))}
    </>
  );
}

export function PlayButton({ e, play, canPlay, played }: { e: Evidence; play: PlayFn; canPlay: boolean; played?: boolean }) {
  return (
    <button type="button" disabled={!canPlay} onClick={() => play(e.start, e.end, e.n)} aria-label={`Play from ${clock(e.start)}`} className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-fog bg-paper px-2.5 text-[13px] tabular-nums hover:bg-cream disabled:opacity-50">
      <Play aria-hidden className={`h-3.5 w-3.5 ${played ? "fill-ink" : ""}`} strokeWidth={1.5} />
      {clock(e.start)}
    </button>
  );
}

export const everyLineUnclear = (call: CallRecord) => Boolean(call.lines[0]?.unclear) && call.lines.every((l) => !l.fixedBy && l.unclear === call.lines[0].unclear);

/** Why nobody can be sure who speaks. When it is the same for the whole call, the reason stands once, above the transcript. */
function Unclear({ call, e }: { call: CallRecord; e: Evidence }) {
  return e.unclear ? <p className="text-[12px] text-graphite">Speaker unclear{everyLineUnclear(call) ? "" : `. ${e.unclear}`}</p> : null;
}

/** Lines of the call, read from the transcript by number. */
export function LineList({ call, lines, play, canPlay, played }: { call: CallRecord; lines: number[]; play: PlayFn; canPlay: boolean; played: Set<number> }) {
  const shown = lines.map((n) => evidence(call, n)).filter((e): e is Evidence => Boolean(e));
  return (
    <ul className="flex flex-col gap-2">
      {shown.map((e) => (
        <li key={e.n} className="flex items-start gap-2.5">
          <PlayButton e={e} play={play} canPlay={canPlay} played={played.has(e.n)} />
          <div className="flex min-w-0 flex-col gap-1 pt-1">
            <p className="text-[15px] leading-snug">
              <span className="mr-2 inline-block align-middle">
                <WhoChip call={call} e={e} />
              </span>
              <Words e={e} />
            </p>
            <Unclear call={call} e={e} />
          </div>
        </li>
      ))}
    </ul>
  );
}
