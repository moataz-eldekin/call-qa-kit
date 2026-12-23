"use client";

import { TriangleAlert } from "lucide-react";
import { useState } from "react";
import type { CardProps } from "@/components/call/ItemCard";
import { LineList } from "@/components/call/Lines";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ErrorNotice } from "@/components/ui/ErrorNotice";
import { Textarea } from "@/components/ui/Field";
import { asAppError, sendJson } from "@/lib/client";
import { useDraft } from "@/lib/drafts";
import { useFocusAfter } from "@/lib/live";
import { URGENT_ANSWERS } from "@/lib/output";
import { CHECKING, urgentState } from "@/lib/review";
import type { AppError, CallRecord, UrgentAnswer } from "@/lib/types";

const HEAD = {
  tell: "Tell someone now",
  unknown: "Not checked for urgent symptoms",
  handed_off: "Urgent words, and a hand-off",
  none: "M1 found nothing urgent",
  answered: "Tell someone now: answered",
};

export function UrgentCard(p: CardProps) {
  const { call } = p;
  const u = call.urgent;
  const f = u.finding;
  const state = urgentState(call);
  const reading = state === "unknown" && !u.noFinding && Boolean(call.run);
  const [note, setNote, forget] = useDraft(`${call.id}:urgent`, u.keptNote);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AppError | null>(null);
  const heading = useFocusAfter<HTMLHeadingElement>(busy);
  const loud = (state === "tell" || state === "unknown") && !reading;

  async function send(answer: UrgentAnswer | null) {
    if (busy) return;
    const sent = note;
    setBusy(true);
    setError(null);
    try {
      const res = await sendJson<{ call: CallRecord }>(`/api/calls/${call.id}/urgent`, "PATCH", { answer, note: sent, rev: u.rev });
      if (answer !== null) forget(sent);
      p.take(res.call);
    } catch (err) {
      const now = (await p.refresh())?.urgent;
      if (answer !== null && now && now.rev > u.rev && now.decision?.answer === answer && now.decision.note === sent.trim()) forget(sent);
      else setError(asAppError(err));
    } finally {
      setBusy(false);
    }
  }
  const lines = (n: number[]) => <LineList call={call} lines={n} play={p.play} canPlay={p.canPlay} played={p.played} />;

  return (
    <section aria-label="Tell someone now" className={`flex flex-col gap-4 rounded-[16px] bg-paper p-5 md:p-6 ${loud ? "outline-2 -outline-offset-2 outline-ink" : ""}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 ref={heading} tabIndex={-1} className="flex scroll-mt-32 items-center gap-2 text-[20px] font-medium tracking-[-0.02em]">
          <TriangleAlert aria-hidden className="h-5 w-5 shrink-0" strokeWidth={1.5} />
          {reading ? "M1 is reading the call for urgent words" : u.decision && !p.checked ? `Tell someone now: ${CHECKING}` : HEAD[state]}
        </h2>
        {!u.decision && !reading ? <Badge tone={loud ? "ink" : "outline"}>A person must answer</Badge> : null}
      </div>

      {u.decision ? (
        <div className="flex flex-col gap-1 text-[14px]">
          {p.checked ? (
            <p>
              {URGENT_ANSWERS[u.decision.answer]}. Answered by {u.decision.by}.
            </p>
          ) : (
            <p className="text-graphite">The app is asking the server if this answer still stands.</p>
          )}
          {u.decision.note ? <p className="whitespace-pre-wrap">Note: {u.decision.note}</p> : null}
        </div>
      ) : state === "tell" ? (
        <p className="text-[15px]">The caller seems to describe something urgent, and {call.whoBy ? "M1 found no hand-off in the call" : "nobody has said yet who is the front desk, so no hand-off counts"}. Listen now. If it is urgent, tell a nurse or doctor, and make sure that someone calls back.</p>
      ) : state === "unknown" && !reading ? (
        <p className="text-[15px]">{u.noFinding ?? "M1 has not read this call yet."} Listen to the whole call, and decide.</p>
      ) : state === "none" ? (
        <p className="text-[15px]">M1 can miss things. Listen before you confirm this.</p>
      ) : null}

      {f?.urgent ? (
        <div className="flex flex-col gap-3">
          <p className="text-[14px] text-graphite">{call.whoBy ? "What the caller says:" : "The lines:"}</p>
          {lines(f.lines)}
          {f.handOff ? (
            <>
              <p className="text-[14px] text-graphite">The hand-off:</p>
              {lines(f.handOffLines)}
            </>
          ) : null}
        </div>
      ) : null}

      {p.canEdit && !reading ? (
        u.decision ? (
          <div className="print:hidden">
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => void send(null)}>
              {busy ? "Saving" : "Change"}
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-3 border-t border-fog pt-4 print:hidden">
            <label className="flex flex-col gap-1.5 text-[14px]">
              <span className="font-medium">Who did you tell, and when? (needed for &ldquo;Someone was told&rdquo;)</span>
              <Textarea rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
            </label>
            <div className="flex flex-wrap gap-2">
              {(["told", "handed_off", "not_urgent"] as const).map((a) => (
                <Button key={a} size="sm" variant={(state === "none" && a === "not_urgent") || (state === "handed_off" && a === "handed_off") || (loud && a === "told") ? "primary" : "secondary"} disabled={busy} onClick={() => void send(a)}>
                  {URGENT_ANSWERS[a]}
                </Button>
              ))}
            </div>
          </div>
        )
      ) : null}
      {error ? <ErrorNotice error={error} /> : null}
      <p className="text-[12px] text-graphite">This is not a safety system. It reads a recording after the call has ended, and it can miss things.</p>
    </section>
  );
}
