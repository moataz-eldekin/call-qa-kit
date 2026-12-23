"use client";

import { Check, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { LineList, type PlayFn } from "@/components/call/Lines";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ErrorNotice } from "@/components/ui/ErrorNotice";
import { Textarea } from "@/components/ui/Field";
import { asAppError, sendJson } from "@/lib/client";
import { useDraft } from "@/lib/drafts";
import { useFocusAfter } from "@/lib/live";
import { CHECKING, NOT_FOUND_TEXT, STATUS_LABELS, STATUSES } from "@/lib/review";
import type { AppError, CallRecord, Status } from "@/lib/types";

export type CardProps = {
  call: CallRecord;
  /** The server has confirmed this copy. While false, no answer of a person is shown. See lib/live.ts. */
  checked: boolean;
  canEdit: boolean;
  play: PlayFn;
  canPlay: boolean;
  played: Set<number>;
  /** Puts a newer copy of the call on the page. */
  take: (c: CallRecord) => void;
  /** Reads the call again. Returns it, or undefined when that failed too. */
  refresh: () => Promise<CallRecord | undefined>;
};

export function ItemCard({ index, open, ...p }: CardProps & { index: number; open: boolean }) {
  const { call, canEdit } = p;
  const item = call.checklist.items[index];
  const review = call.items[index];
  const s = review.suggestion;
  const d = review.decision;
  const [note, setNote, forget] = useDraft(`${call.id}:${item.id}`, review.keptNote);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AppError | null>(null);
  const heading = useFocusAfter<HTMLHeadingElement>(busy);
  const reading = !s && !review.noSuggestion && !d && Boolean(call.run);
  const lines = s ? [...s.lines, ...s.nearby] : [];
  const listened = lines.length === 0 || lines.some((n) => p.played.has(n));

  async function send(status: Status | null) {
    if (busy) return;
    const sent = note;
    setBusy(true);
    setError(null);
    try {
      const res = await sendJson<{ call: CallRecord }>(`/api/calls/${call.id}/items/${item.id}`, "PATCH", { status, note: sent, rev: review.rev });
      if (status !== null) forget(sent);
      p.take(res.call);
    } catch (err) {
      const now = (await p.refresh())?.items[index];
      // The answer got lost, but the save went through: nothing to repeat.
      if (status !== null && now && now.rev > review.rev && now.decision?.status === status && now.decision.note === sent.trim()) forget(sent);
      else setError(asAppError(err));
    } finally {
      setBusy(false);
    }
  }

  const found = (n: number[]) => <LineList call={call} lines={n} play={p.play} canPlay={p.canPlay} played={p.played} />;
  const proof = s ? (
    <div className="flex flex-col gap-3">
      {s.status === "na" ? (
        <>
          <p className="text-[14px] text-graphite">Does not apply when: {item.na}</p>
          {found(s.lines)}
        </>
      ) : s.status === "not_met" ? (
        <p className="text-[15px] font-medium">{NOT_FOUND_TEXT}.</p>
      ) : null}
      {s.status === "not_met" ? <p className="text-[14px] text-graphite">We looked for: {item.met.join(". ")}.</p> : null}
      {s.status === "met" || s.status === "partly"
        ? s.parts.map((part, k) => (
            <div key={k} className="flex flex-col gap-2">
              {item.met.length > 1 ? (
                <p className="text-[14px] text-graphite">
                  {part.found ? "Found" : NOT_FOUND_TEXT}: {item.met[k]}
                </p>
              ) : null}
              {part.found ? found(part.lines) : null}
            </div>
          ))
        : null}
      {s.nearby.length ? (
        <div className="flex flex-col gap-2">
          <p className="text-[14px] text-graphite">Nearby lines to check:</p>
          {found(s.nearby)}
        </div>
      ) : s.status === "not_met" ? (
        <p className="text-[14px] text-graphite">M1 pointed at no nearby line. Listen to the whole call.</p>
      ) : null}
      {s.reason ? <p className="text-[13px] text-graphite">M1&apos;s reason, not checked by the app: {s.reason}</p> : null}
    </div>
  ) : null;

  return (
    <li className="flex flex-col gap-4 rounded-[16px] bg-paper p-5 md:p-6" data-item={item.id}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
        <h3 ref={heading} tabIndex={-1} className="scroll-mt-32 text-[17px] leading-snug font-medium">
          {item.question}
        </h3>
        {d && !p.checked ? (
          <Badge tone="outline">{CHECKING}</Badge>
        ) : d ? (
          <Badge tone="fog">
            <Check aria-hidden className="h-3.5 w-3.5" strokeWidth={2} />
            {STATUS_LABELS[d.status]}
          </Badge>
        ) : (
          <Badge tone={s ? "outline" : reading ? "outline" : "ink"}>{s ? `M1 suggests: ${STATUS_LABELS[s.status]}` : reading ? "M1 is reading" : "Needs a person"}</Badge>
        )}
      </div>

      {!s && !reading && !d ? (
        <p className="text-[14px] text-graphite">
          {review.noSuggestion ?? "M1 has not read this item yet."} Listen to the call and decide. Met means: {item.met.join(". ")}.{item.na ? ` Does not apply when: ${item.na}.` : ""}
        </p>
      ) : null}

      {d ? (
        <>
          <div className="flex flex-col gap-1 text-[14px]">
            {p.checked ? (
              <p>
                Confirmed by {d.by}. <span className="text-graphite">{d.suggested ? (d.agreed ? "Same as M1's suggestion." : `M1 suggested: ${STATUS_LABELS[d.suggested]}.`) : "M1 had no suggestion."}</span>
              </p>
            ) : (
              <p className="text-graphite">The app is asking the server if this answer still stands.</p>
            )}
            {d.note ? <p className="whitespace-pre-wrap">Note: {d.note}</p> : null}
          </div>
          {proof ? (
            <details open={open}>
              <summary className="cursor-pointer text-[14px] underline-offset-4 hover:underline">What M1 suggested, and the lines</summary>
              <div className="flex flex-col gap-3 pt-3">
                <p className="text-[14px]">M1 suggested: {STATUS_LABELS[s!.status]}.</p>
                {proof}
              </div>
            </details>
          ) : null}
        </>
      ) : (
        proof
      )}

      {canEdit ? (
        d ? (
          <div className="flex flex-wrap items-center gap-3 print:hidden">
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => void send(null)}>
              {busy ? "Saving" : "Change"}
            </Button>
            {call.finished && p.checked ? <span className="text-[13px] text-graphite">This opens the review again. It becomes a draft.</span> : null}
          </div>
        ) : (
          <div className="flex flex-col gap-3 border-t border-fog pt-4 print:hidden">
            <label className="flex flex-col gap-1.5 text-[14px]">
              <span className="font-medium">Note (optional)</span>
              <Textarea rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {s ? (
                <Button size="sm" disabled={busy} onClick={() => void send(s.status)}>
                  {busy ? <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" strokeWidth={1.5} /> : <Check aria-hidden className="h-4 w-4" strokeWidth={1.5} />}
                  Agree: {STATUS_LABELS[s.status]}
                </Button>
              ) : null}
              <span className="text-[13px] text-graphite">{s ? "or change it to" : "Your decision:"}</span>
              {STATUSES.filter((x) => x !== s?.status).map((x) => (
                <Button key={x} size="sm" variant="secondary" disabled={busy} onClick={() => void send(x)}>
                  {STATUS_LABELS[x]}
                </Button>
              ))}
            </div>
            {!listened && p.canPlay ? <p className="text-[13px] text-graphite">You have not played any of these lines yet.</p> : null}
          </div>
        )
      ) : null}
      {error ? <ErrorNotice error={error} /> : null}
    </li>
  );
}
