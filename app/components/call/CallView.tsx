"use client";

import { LoaderCircle, Printer } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import { LocalTime } from "@/components/LocalDay";
import { ApiCallsPanel } from "@/components/call/ApiCallsPanel";
import { ItemCard } from "@/components/call/ItemCard";
import { NoAnswer } from "@/components/NoAnswer";
import { Transcript } from "@/components/call/Transcript";
import { UrgentCard } from "@/components/call/UrgentCard";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonClass } from "@/components/ui/Button";
import { ErrorNotice } from "@/components/ui/ErrorNotice";
import { Textarea } from "@/components/ui/Field";
import { api, asAppError, postJson } from "@/lib/client";
import { useDraft } from "@/lib/drafts";
import { useFocusAfter, useLive } from "@/lib/live";
import { totalText } from "@/lib/output";
import { CHECKING, DRAFT_LABEL, isFinal, leftToConfirm, NOT_CONFIRMED_LABEL } from "@/lib/review";
import type { AppError, CallRecord, Role } from "@/lib/types";

const read = (a: unknown) => (a as { call: CallRecord }).call;
/** An older copy never replaces a newer one. */
const newer = (next: CallRecord, now: CallRecord) => next.version >= now.version;
const every = (c: CallRecord) => (c.run ? 1500 : undefined);

export function CallView({ initial, role, userId, demo }: { initial: CallRecord; role: Role; userId: string; demo: boolean }) {
  const router = useRouter();
  const { data: call, checked, problem, gone, take, refresh } = useLive(`/api/calls/${initial.id}`, initial, read, { newer, every });
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<AppError | null>(null);
  const [played, setPlayed] = useState<Set<number>>(new Set());
  const state = useFocusAfter<HTMLDivElement>(Boolean(busy));
  const audio = useRef<HTMLAudioElement>(null);
  const stopAt = useRef<number | null>(null);

  const url = `/api/calls/${call.id}`;
  const left = leftToConfirm(call);
  // A person's answers are shown only when the server has confirmed this copy.
  const waiting = !checked && (Boolean(call.finished) || left <= call.items.length);
  const final = isFinal(call) && checked;
  const label = waiting ? CHECKING : final ? `Reviewed by ${call.finished!.by}` : DRAFT_LABEL;
  const canEdit = role === "supervisor";
  const working = Boolean(call.run);
  const canPlay = Boolean(call.sample || call.audio);
  const notUrgentChecked = call.urgent.finding || call.urgent.decision ? 0 : 1;
  const missing = call.whoBy ? call.items.filter((i) => !i.suggestion && !i.decision).length + notUrgentChecked : call.words.length ? 1 + notUrgentChecked : 0;
  const undeleted = !working && role !== "staff" && Boolean(call.jobsAtSully?.length);

  const play = useCallback((start: number, end: number, n: number) => {
    const el = audio.current;
    if (!el) return;
    el.currentTime = Math.max(0, start - 0.1);
    stopAt.current = end + 0.25;
    void el.play().then(
      () => setPlayed((cur) => new Set(cur).add(n)),
      () => undefined,
    );
  }, []);

  /** One of the buttons at the top or bottom of the page. */
  async function run(name: string, fn: () => Promise<{ call: CallRecord }>) {
    setBusy(name);
    setError(null);
    try {
      take((await fn()).call);
    } catch (err) {
      setError(asAppError(err));
      void refresh();
    } finally {
      setBusy(null);
    }
  }

  async function removeCall() {
    if (!window.confirm(`Delete this call, its recording and its review? This cannot be undone.${undeleted ? " Sully may still have the recording, and the app then forgets its number there. Delete it at Sully first." : ""}`)) return;
    setBusy("delete");
    try {
      await api(url, { method: "DELETE" });
      router.push("/");
      router.refresh();
    } catch (err) {
      setError(asAppError(err));
      setBusy(null);
    }
  }

  if (gone) return <NoAnswer problem={problem!} gone />;
  const card = { call, checked, canEdit, play, canPlay, played, take, refresh };

  return (
    <div className="flex flex-1 flex-col">
      {final ? null : <p className="fixed inset-x-0 top-0 hidden bg-paper py-1 text-center text-[14px] font-semibold print:block">{waiting ? NOT_CONFIRMED_LABEL : DRAFT_LABEL}</p>}
      <section className="mx-auto flex w-full max-w-[1200px] flex-col gap-5 px-6 pt-8 pb-8">
        <Link href="/" className="text-[14px] text-graphite underline-offset-4 hover:underline print:hidden">
          All calls
        </Link>
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="flex min-w-0 flex-col gap-2">
            <h1 className="text-[28px] leading-tight font-medium tracking-[-0.03em] break-words md:text-[32px]">{call.title}</h1>
            <p className="text-[14px] text-graphite">
              {call.checklist.name}. Added by {call.createdBy.name}, <LocalTime iso={call.createdAt} />.{call.staff ? ` Front desk: ${call.staff.name}.` : ""} {call.source === "sample" ? "Made-up sample call." : ""}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 print:hidden">
            <Link href={`/print/${call.id}`} className={buttonClass("secondary", "sm")}>
              <Printer aria-hidden className="h-4 w-4" strokeWidth={1.5} />
              Print
            </Link>
            <a href={`${url}/export?format=csv`} className={buttonClass("secondary", "sm")}>
              CSV
            </a>
            <a href={`${url}/export?format=json`} className={buttonClass("secondary", "sm")}>
              JSON
            </a>
          </div>
        </div>

        <div ref={state} tabIndex={-1} role="group" aria-label="The state of this review" className="flex flex-col gap-3 rounded-[16px] border border-fog p-5 md:flex-row md:items-center md:justify-between" aria-live="polite">
          <div className="flex flex-col gap-1.5">
            <span>
              <Badge tone={final ? "sky" : waiting ? "outline" : "ink"}>{label}</Badge>
            </span>
            <p className="text-[16px]">{waiting ? "The app is asking the server for the newest answers." : final ? totalText(call) : working ? (call.state === "transcribing" ? "Sully Transcription is writing down the call." : "M1 is reading the call. You can start with the items that are ready.") : !call.lines.length ? "There are no words yet, so nobody can review this call." : !call.whoBy ? "First, a person says who is who in the call." : `${left} of ${call.items.length + 1} still to confirm. There is no total until a person confirms every item.`}</p>
            {isFinal(call) ? <p className="text-[13px] text-graphite">Met counts 1, partly met counts a half, not met counts 0. Items that do not apply are left out.</p> : null}
          </div>
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            {working ? <LoaderCircle aria-label="Working" className="h-5 w-5 animate-spin" strokeWidth={1.5} /> : null}
            {canEdit && !working && (missing > 0 || call.state === "failed") ? (
              <Button size="sm" variant="secondary" disabled={Boolean(busy)} onClick={() => void run("ask", () => postJson(`${url}/ask`, {}))}>
                {call.state === "failed" ? "Transcribe again" : !call.whoBy ? "Ask M1 again" : `Ask M1 for the ${missing} missing answer${missing === 1 ? "" : "s"}`}
                {demo ? "" : " (billable)"}
              </Button>
            ) : null}
            {canEdit && !isFinal(call) && call.whoBy ? (
              <Button size="sm" disabled={left > 0 || working || Boolean(busy)} onClick={() => void run("finish", () => postJson(`${url}/finish`, {}))}>
                {busy === "finish" ? "Saving" : "Finish the review"}
              </Button>
            ) : null}
          </div>
        </div>
        {problem ? <NoAnswer problem={problem} /> : null}
        {undeleted ? (
          <ErrorNotice
            error={{ title: "Sully may still have this recording", message: "The app asks Sully to delete its copy when the work is done, and Sully did not confirm that. Nothing on this page is lost." }}
            action={
              canEdit ? (
                <Button size="sm" variant="secondary" disabled={Boolean(busy)} onClick={() => void run("sully", () => postJson(`${url}/delete-at-sully`, {}))}>
                  {busy === "sully" ? "Asking Sully" : "Delete it at Sully"}
                </Button>
              ) : null
            }
          />
        ) : null}
        {call.error ? <ErrorNotice error={call.error} /> : null}
        {error ? <ErrorNotice error={error} /> : null}
      </section>

      {call.lines.length ? (
        <>
          <div className="sticky top-0 z-10 border-y border-fog bg-paper print:hidden">
            <div className="mx-auto flex w-full max-w-[1200px] flex-wrap items-center gap-x-4 gap-y-1 px-6 py-2">
              {final ? null : <Badge tone={waiting ? "outline" : "ink"}>{label}</Badge>}
              {canPlay ? (
                <audio
                  ref={audio}
                  controls
                  preload="metadata"
                  src={`${url}/audio`}
                  className="h-10 min-w-[260px] flex-1"
                  aria-label="The recording"
                  onTimeUpdate={(e) => {
                    if (stopAt.current !== null && e.currentTarget.currentTime >= stopAt.current) {
                      stopAt.current = null;
                      e.currentTarget.pause();
                    }
                  }}
                />
              ) : (
                <p className="py-2 text-[14px] text-graphite">The recording was deleted. The words and the review are still here.</p>
              )}
            </div>
          </div>
          <div className="flex-1 bg-cream">
            <div className="mx-auto grid w-full max-w-[1200px] gap-6 px-4 py-8 sm:px-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start">
              <div className="flex min-w-0 flex-col gap-4">
                <UrgentCard {...card} />
                {call.whoBy || working ? (
                  <>
                    <h2 className="px-1 pt-2 text-[20px] font-medium tracking-[-0.02em]">The checklist</h2>
                    <ul className="flex flex-col gap-4">
                      {call.items.map((i, k) => (
                        <ItemCard key={i.itemId} {...card} canEdit={canEdit && Boolean(call.whoBy)} index={k} open={role === "staff"} />
                      ))}
                    </ul>
                  </>
                ) : (
                  <div className="rounded-[16px] bg-paper p-6 text-[15px]">
                    <p className="font-medium">First, who is who?</p>
                    <p className="mt-1 text-graphite">The app could not tell the front desk from the caller. {canEdit ? "Set the speakers in the call, then M1 can read the checklist. When nobody answered the call, only the caller speaks, and that is fine." : "A supervisor sets the speakers."}</p>
                  </div>
                )}
                {isFinal(call) || call.replies.length ? <Replies call={call} role={role} userId={userId} take={take} refresh={refresh} /> : null}
              </div>
              <div className="flex min-w-0 flex-col gap-4">
                <Transcript {...card} demo={demo} />
              </div>
            </div>
          </div>
        </>
      ) : null}

      {role === "staff" ? null : (
        <section className="mx-auto flex w-full max-w-[1200px] flex-col gap-4 px-6 py-8 print:hidden">
          <details className="rounded-[16px] border border-fog p-5">
            <summary className="cursor-pointer text-[16px] font-medium">Change log ({call.log.length})</summary>
            <ul className="mt-3 flex flex-col gap-1.5 text-[14px]">
              {call.log.map((l, k) => (
                <li key={k}>
                  <span className="text-graphite">
                    <LocalTime iso={l.at} /> {l.by}:
                  </span>{" "}
                  {l.what}
                </li>
              ))}
            </ul>
          </details>
          <ApiCallsPanel calls={call.calls} />
          {canEdit ? (
            <div className="flex flex-wrap gap-2">
              {call.audio && call.words.length ? (
                <Button size="sm" variant="secondary" disabled={Boolean(busy)} onClick={() => window.confirm("Delete the recording? The words and the review stay, but nobody can listen any more.") && void run("audio", () => api(`${url}?only=recording`, { method: "DELETE" }))}>
                  Delete the recording
                </Button>
              ) : null}
              <Button size="sm" variant="secondary" disabled={Boolean(busy)} onClick={() => void removeCall()}>
                Delete the call
              </Button>
            </div>
          ) : null}
        </section>
      )}
    </div>
  );
}

function Replies({ call, role, userId, take, refresh }: { call: CallRecord; role: Role; userId: string; take: (c: CallRecord) => void; refresh: () => Promise<CallRecord | undefined> }) {
  const [text, setText, forget] = useDraft(`${call.id}:reply:${userId}`);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AppError | null>(null);
  const canReply = role !== "admin" && isFinal(call);
  const field = useFocusAfter<HTMLTextAreaElement>(busy);

  async function send() {
    const sent = text;
    setBusy(true);
    setError(null);
    try {
      const res = await postJson<{ call: CallRecord }>(`/api/calls/${call.id}/reply`, { text: sent });
      forget(sent);
      take(res.call);
    } catch (err) {
      // The answer got lost, but the reply went through: do not ask for it twice.
      const now = await refresh();
      if (now && now.replies.length > call.replies.length && now.replies.some((r, k) => k >= call.replies.length && r.byId === userId && r.text === sent.trim())) forget(sent);
      else setError(asAppError(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section aria-labelledby="replies" className="flex flex-col gap-4 rounded-[16px] bg-paper p-5 md:p-6">
      <h2 id="replies" className="text-[20px] font-medium tracking-[-0.02em]">
        Replies
      </h2>
      {call.replies.length ? (
        <ul className="flex flex-col gap-3">
          {call.replies.map((r, k) => (
            <li key={k} className="rounded-[12px] bg-cream p-3 text-[15px]">
              <p className="text-[13px] text-graphite">
                {r.by}, <LocalTime iso={r.at} />
              </p>
              <p className="break-words whitespace-pre-wrap">{r.text}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[14px] text-graphite">No replies yet.</p>
      )}
      {canReply ? (
        <div className="flex flex-col gap-3 print:hidden">
          <label className="flex flex-col gap-1.5 text-[14px]">
            <span className="font-medium">{role === "staff" ? "Your reply. Say what you see differently, or what would help you." : "Write back"}</span>
            <Textarea ref={field} rows={3} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} />
          </label>
          <div>
            <Button size="sm" disabled={busy || !text.trim()} onClick={() => void send()}>
              {busy ? "Sending" : "Send"}
            </Button>
          </div>
        </div>
      ) : null}
      {error ? <ErrorNotice error={error} /> : null}
    </section>
  );
}
