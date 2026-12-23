"use client";

import { ArrowLeftRight } from "lucide-react";
import { useState } from "react";
import type { CardProps } from "@/components/call/ItemCard";
import { everyLineUnclear, PlayButton, WhoChip, Words } from "@/components/call/Lines";
import { Button } from "@/components/ui/Button";
import { ErrorNotice } from "@/components/ui/ErrorNotice";
import { asAppError, sendJson } from "@/lib/client";
import { evidence, WHO_LABELS } from "@/lib/lines";
import { useFocusAfter } from "@/lib/live";
import type { AppError, CallRecord, Line, Who } from "@/lib/types";

const WHO: Who[] = ["desk", "caller", "other"];
const OTHER_SIDE: Record<Who, Who> = { desk: "caller", caller: "desk", other: "other" };

export function Transcript(p: CardProps & { demo: boolean }) {
  const { call } = p;
  const mustSet = !call.whoBy && !call.run;
  const [editing, setEditing] = useState(false);
  // Three ways to say who speaks. Only a single line that a person sets loses its "Speaker unclear" mark.
  const [staged, setStaged] = useState<Record<number, Who>>({});
  const [voice, setVoice] = useState<Record<number, Who>>({});
  const [swapped, setSwapped] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AppError | null>(null);
  const edit = p.canEdit && !call.run && (editing || mustSet);
  const heading = useFocusAfter<HTMLHeadingElement>(busy, edit);
  const whoOf = (l: Line): Who | "" => {
    if (staged[l.n]) return staged[l.n];
    if (!call.whoBy) return voice[l.voice] ?? "";
    return swapped ? OTHER_SIDE[l.who] : l.who;
  };
  const open = call.lines.filter((l) => !whoOf(l)).length;
  const changed = swapped || Object.keys(voice).length > 0 || Object.keys(staged).length > 0;
  const moved = call.lines.some((l) => whoOf(l) !== l.who);
  const confirmed = p.checked ? call.items.filter((i) => i.decision).length + (call.urgent.decision && call.whoBy ? 1 : 0) : 0;
  const unclear = call.lines.filter((l) => l.unclear && !l.fixedBy).length;
  const voices = [...new Set(call.lines.map((l) => l.voice))].sort((a, b) => a - b);

  const set = (n: number, who: Who) => setStaged((cur) => ({ ...cur, [n]: who }));
  function swap() {
    setSwapped((cur) => !cur);
    setStaged((cur) => Object.fromEntries(Object.entries(cur).map(([n, who]) => [n, OTHER_SIDE[who]])));
  }
  function reset() {
    setStaged({});
    setVoice({});
    setSwapped(false);
    setEditing(false);
  }

  async function save(ask: boolean) {
    setBusy(true);
    setError(null);
    try {
      const changes = Object.entries(staged).map(([n, who]) => ({ n: Number(n), who }));
      const byVoice = call.whoBy ? [] : Object.entries(voice).map(([v, who]) => ({ voice: Number(v), who }));
      const res = await sendJson<{ call: CallRecord }>(`/api/calls/${call.id}/speakers`, "POST", { changes, voices: byVoice, swap: swapped, ask });
      reset();
      p.take(res.call);
    } catch (err) {
      setError(asAppError(err)); // the choices stay on the page
      void p.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="transcript" className="flex flex-col gap-4 rounded-[16px] bg-paper p-5 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="transcript" ref={heading} tabIndex={-1} className="scroll-mt-32 text-[20px] font-medium tracking-[-0.02em]">
          The call
        </h2>
        {p.canEdit && !edit && call.whoBy && !call.run ? (
          <Button size="sm" variant="secondary" className="print:hidden" onClick={() => setEditing(true)}>
            Fix who speaks
          </Button>
        ) : null}
      </div>
      <p className="text-[13px] text-graphite">
        {call.whoBy ? `Who speaks was set by ${call.whoBy}.` : "Nobody has said who speaks yet."} {call.whoBy && everyLineUnclear(call) ? `Every line has an unclear speaker. ${call.lines[0].unclear} Check them, and fix what is wrong.` : call.whoBy && unclear ? `${unclear} line${unclear === 1 ? " has" : "s have"} an unclear speaker.` : ""} Words with dots under them: Sully was not sure.
      </p>

      {edit ? (
        <div className="flex flex-col gap-3 rounded-[12px] bg-cream p-4 text-[14px] print:hidden">
          {mustSet ? <p className="font-medium">Say who is who. The app does not guess. When nobody answered the call, every voice is the caller.</p> : null}
          <div className="flex flex-wrap gap-2">
            {call.whoBy ? (
              <Button size="sm" variant="secondary" aria-pressed={swapped} onClick={swap}>
                <ArrowLeftRight aria-hidden className="h-4 w-4" strokeWidth={1.5} />
                Swap front desk and caller
              </Button>
            ) : (
              voices.map((v) => (
                <label key={v} className="flex items-center gap-2">
                  Voice {v + 1} is
                  <select className="rounded-[4px] border border-fog bg-paper px-2 py-1.5" value={voice[v] ?? ""} onChange={(e) => setVoice((cur) => ({ ...cur, [v]: e.target.value as Who }))}>
                    <option value="" disabled>
                      choose
                    </option>
                    {WHO.map((w) => (
                      <option key={w} value={w}>
                        {WHO_LABELS[w]}
                      </option>
                    ))}
                  </select>
                </label>
              ))
            )}
          </div>
          <p className="text-graphite">
            {call.whoBy ? "A swap changes the sides and keeps every unclear mark. Set or check single lines below to clear theirs." : "Then fix single lines below. Every line needs a side."} {confirmed && moved ? `Saving sends ${confirmed} confirmed answer${confirmed === 1 ? "" : "s"} back to "to confirm", because M1 read the old lines. Your notes stay.` : ""}
            {p.demo ? " In demo mode there is no saved reply for changed lines, so a person decides each item." : ""}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={busy || !changed || open > 0} onClick={() => void save(true)}>
              {busy ? "Saving" : p.demo ? "Save and check the call" : "Save and ask M1 (about 1 cent)"}
            </Button>
            <Button size="sm" variant="secondary" disabled={busy || !changed || open > 0} onClick={() => void save(false)}>
              Save only
            </Button>
            {mustSet ? null : (
              <Button
                size="sm"
                variant="ghost"
                onClick={reset}
              >
                Cancel
              </Button>
            )}
          </div>
          {error ? <ErrorNotice error={error} /> : null}
        </div>
      ) : null}

      <ol className="flex flex-col gap-1">
        {call.lines.map((l) => {
          const e = evidence(call, l.n)!;
          return (
            <li key={l.n} id={`line-${l.n}`} className={`flex items-start gap-2.5 rounded-[8px] p-1.5 ${p.played.has(l.n) ? "bg-cream" : ""}`}>
              <PlayButton e={e} play={p.play} canPlay={p.canPlay} played={p.played.has(l.n)} />
              <div className="flex min-w-0 flex-1 flex-col gap-1 pt-1">
                <p className="text-[15px] leading-snug">
                  <span className="mr-2 inline-block align-middle">
                    {edit ? (
                      <select aria-label={`Who speaks in line ${l.n}`} className={`rounded-[4px] border px-1.5 py-0.5 text-[13px] ${staged[l.n] ? "border-ink bg-cream" : "border-fog bg-paper"}`} value={whoOf(l)} onChange={(ev) => ev.target.value && set(l.n, ev.target.value as Who)}>
                        {whoOf(l) ? null : <option value="">Who?</option>}
                        {WHO.map((w) => (
                          <option key={w} value={w}>
                            {WHO_LABELS[w]}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <WhoChip call={call} e={e} />
                    )}
                  </span>
                  <Words e={e} />
                </p>
                {e.unclear && call.whoBy && (edit || !everyLineUnclear(call)) ? (
                  <p className="text-[12px] text-graphite">
                    {edit && staged[l.n] ? "You set this line." : `Speaker unclear. ${everyLineUnclear(call) ? "" : e.unclear}`}{" "}
                    {edit && !staged[l.n] ? (
                      <button type="button" aria-label={`Line ${l.n}: the speaker is right`} onClick={() => set(l.n, whoOf(l) as Who)} className="underline underline-offset-4">
                        This is right
                      </button>
                    ) : null}
                  </p>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
