"use client";

import { ArrowLeftRight } from "lucide-react";
import { useState } from "react";
import type { CardProps } from "@/components/call/ItemCard";
import { everyLineUnclear, PlayButton, WhoChip, Words } from "@/components/call/Lines";
import { Button } from "@/components/ui/Button";
import { ErrorNotice } from "@/components/ui/ErrorNotice";
import { asAppError, sendJson } from "@/lib/client";
import { evidence, WHO_LABELS } from "@/lib/lines";
import type { AppError, CallRecord, Who } from "@/lib/types";

const WHO: Who[] = ["desk", "caller", "other"];

export function Transcript(p: CardProps & { demo: boolean }) {
  const { call } = p;
  const mustSet = !call.whoBy && !call.run;
  const [editing, setEditing] = useState(false);
  const [staged, setStaged] = useState<Record<number, Who>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AppError | null>(null);
  const edit = p.canEdit && !call.run && (editing || mustSet);
  const whoOf = (n: number): Who | "" => staged[n] ?? (call.whoBy ? call.lines.find((l) => l.n === n)!.who : "");
  const changed = Object.keys(staged).length;
  const confirmed = call.items.filter((i) => i.decision).length + (call.urgent.decision ? 1 : 0);
  const unclear = call.lines.filter((l) => l.unclear && !l.fixedBy).length;
  const voices = [...new Set(call.lines.map((l) => l.voice))].sort((a, b) => a - b);

  const set = (lines: number[], who: (n: number) => Who) => setStaged((cur) => ({ ...cur, ...Object.fromEntries(lines.map((n) => [n, who(n)])) }));

  async function save(ask: boolean) {
    setBusy(true);
    setError(null);
    try {
      const changes = Object.entries(staged).map(([n, who]) => ({ n: Number(n), who }));
      const res = await sendJson<{ call: CallRecord }>(`/api/calls/${call.id}/speakers`, "POST", { changes, ask });
      setStaged({});
      setEditing(false);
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
        <h2 id="transcript" className="text-[20px] font-medium tracking-[-0.02em]">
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
          {mustSet ? <p className="font-medium">Say who is who. The app does not guess.</p> : null}
          <div className="flex flex-wrap gap-2">
            {call.whoBy ? (
              <Button size="sm" variant="secondary" onClick={() => set(call.lines.map((l) => l.n), (n) => (whoOf(n) === "desk" ? "caller" : whoOf(n) === "caller" ? "desk" : "other"))}>
                <ArrowLeftRight aria-hidden className="h-4 w-4" strokeWidth={1.5} />
                Swap front desk and caller
              </Button>
            ) : (
              voices.map((v) => (
                <label key={v} className="flex items-center gap-2">
                  Voice {v + 1} is
                  <select className="rounded-[4px] border border-fog bg-paper px-2 py-1.5" defaultValue="" onChange={(e) => e.target.value && set(call.lines.filter((l) => l.voice === v).map((l) => l.n), () => e.target.value as Who)}>
                    <option value="">choose</option>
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
            Then fix single lines below. {confirmed ? `Saving sends ${confirmed} confirmed answer${confirmed === 1 ? "" : "s"} back to "to confirm", because M1 read the old lines. Your notes stay.` : ""}
            {p.demo ? " In demo mode there is no saved reply for changed lines, so a person decides each item." : ""}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={busy || !changed} onClick={() => void save(true)}>
              {busy ? "Saving" : p.demo ? "Save and check the call" : "Save and ask M1 (about 1 cent)"}
            </Button>
            <Button size="sm" variant="secondary" disabled={busy || !changed} onClick={() => void save(false)}>
              Save only
            </Button>
            {mustSet ? null : (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setStaged({});
                  setEditing(false);
                }}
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
                      <select aria-label={`Who speaks in line ${l.n}`} className={`rounded-[4px] border px-1.5 py-0.5 text-[13px] ${staged[l.n] ? "border-ink bg-cream" : "border-fog bg-paper"}`} value={whoOf(l.n)} onChange={(ev) => ev.target.value && set([l.n], () => ev.target.value as Who)}>
                        {whoOf(l.n) ? null : <option value="">Who?</option>}
                        {WHO.map((w) => (
                          <option key={w} value={w}>
                            {WHO_LABELS[w]}
                          </option>
                        ))}
                      </select>
                    ) : call.whoBy ? (
                      <WhoChip e={e} />
                    ) : (
                      <span className="rounded-[30px] bg-fog px-2.5 py-0.5 text-[12px] font-medium">Voice {l.voice + 1}</span>
                    )}
                  </span>
                  <Words e={e} />
                </p>
                {e.unclear && call.whoBy && !everyLineUnclear(call) ? <p className="text-[12px] text-graphite">Speaker unclear. {e.unclear}</p> : null}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
