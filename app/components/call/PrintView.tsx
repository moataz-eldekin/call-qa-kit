"use client";

import { ArrowLeft, Printer } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { LocalDay } from "@/components/LocalDay";
import { NoAnswer } from "@/components/NoAnswer";
import { Button, buttonClass } from "@/components/ui/Button";
import { CopyButton } from "@/components/ui/CopyButton";
import { useLive } from "@/lib/live";
import { asText, reviewLabel, rows, totalText } from "@/lib/output";
import { CHECKING, DRAFT_LABEL, isFinal, NOT_CONFIRMED_LABEL } from "@/lib/review";
import type { CallRecord } from "@/lib/types";

const read = (a: unknown) => (a as { call: CallRecord }).call;
const newer = (next: CallRecord, now: CallRecord) => next.version >= now.version;

/**
 * The printed review. Paper cannot be corrected later, so nothing of the review is on the page until the server has confirmed
 * this copy: before that, and when the check fails, the page says "Not confirmed", also when it is printed from the browser menu.
 */
export function PrintView({ initial, clinic }: { initial: CallRecord; clinic: string }) {
  const { data: call, checked, problem, gone, refresh } = useLive(`/api/calls/${initial.id}`, initial, read, { newer });
  const [asked, setAsked] = useState(0);
  const printed = useRef(0);
  const final = isFinal(call) && checked;
  const label = !checked ? NOT_CONFIRMED_LABEL : final ? "" : DRAFT_LABEL;

  // The browser uses the page title as the name of a PDF file.
  const title = `${!checked || gone ? NOT_CONFIRMED_LABEL : final ? "Review" : DRAFT_LABEL}: ${call.title}`;
  const setTitle = useCallback(() => void (document.title = title), [title]);
  useEffect(() => {
    setTitle();
    window.addEventListener("beforeprint", setTitle);
    return () => window.removeEventListener("beforeprint", setTitle);
  }, [setTitle]);

  /** The button asks the server first. The dialog opens only after the new answer is on the page. */
  const print = async () => void ((await refresh()) && setAsked((n) => n + 1));
  useEffect(() => {
    if (asked === printed.current) return;
    printed.current = asked;
    if (checked) window.print();
  }, [asked, checked]);

  if (gone) return <NoAnswer problem={problem!} gone />;
  return (
    <main className="mx-auto flex w-full max-w-[800px] flex-col gap-6 px-6 py-8 print:px-0 print:py-8">
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <Link href={`/calls/${call.id}`} className={buttonClass("ghost")}>
          <ArrowLeft aria-hidden className="h-4 w-4" strokeWidth={1.5} />
          Back to the call
        </Link>
        <span className="flex-1" />
        {checked ? <CopyButton text={asText(call)} label="Copy text" /> : null}
        <Button size="sm" disabled={!checked} onClick={() => void print()}>
          <Printer aria-hidden className="h-4 w-4" strokeWidth={1.5} />
          Print or save as PDF
        </Button>
      </div>
      {problem ? (
        <div className="print:hidden">
          <NoAnswer problem={problem} />
        </div>
      ) : null}
      {/* A fixed line repeats at the top of every printed page. */}
      {label ? <p className="fixed inset-x-0 top-0 hidden bg-paper py-1 text-center text-[14px] font-semibold print:block">{label}</p> : null}
      <header className="flex flex-col gap-2">
        <p className="text-[14px] text-graphite">{clinic}</p>
        <h1 className="text-[26px] leading-tight font-medium break-words">Call review: {call.title}</h1>
        <p className="text-[14px]">
          Checklist: {call.checklist.name}. Call added on <LocalDay iso={call.createdAt} />.{call.staff ? ` Front desk: ${call.staff.name}.` : ""}
        </p>
        <p role="status" className={`rounded-[4px] border-2 px-4 py-3 text-[16px] ${final ? "border-fog" : "border-ink font-semibold"}`}>
          {!checked ? (
            <>
              <span className="print:hidden">{CHECKING} </span>
              {NOT_CONFIRMED_LABEL}. The app has not checked this review with the server yet, so it is not shown here. Do not use this page.
            </>
          ) : (
            `${final ? `${reviewLabel(call)}. ` : ""}${totalText(call)}`
          )}
        </p>
      </header>
      {checked ? (
        <ol className="flex flex-col">
          {rows(call).map((r, i) => (
            <li key={i} className="flex break-inside-avoid flex-col gap-1.5 border-t border-fog py-4 text-[14px]">
              <p className="font-medium">{r.question}</p>
              <p>
                {r.confirmed ? (
                  <>
                    <span className="text-graphite">The person&apos;s answer:</span> <span className="font-medium">{r.answer}</span> <span className="text-graphite">(confirmed by {r.by})</span>
                  </>
                ) : (
                  <span className="italic">{r.answer}</span>
                )}
              </p>
              {r.note ? <p className="whitespace-pre-wrap">Note: {r.note}</p> : null}
              <div className="flex flex-col gap-0.5 text-graphite">
                <p>
                  M1 suggested: {r.suggested}
                  {r.missing ? `. ${r.missing}` : ""}
                </p>
                {r.found.length || r.nearby.length ? (
                  <ul className="flex flex-col gap-0.5 pl-3">
                    {r.found.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                    {r.nearby.map((s) => (
                      <li key={s}>Nearby: {s}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </li>
          ))}
        </ol>
      ) : null}
      <footer className="border-t border-fog pt-4 text-[12px] text-graphite">
        {checked ? reviewLabel(call) : NOT_CONFIRMED_LABEL}. A coaching aid, not for discipline or automatic decisions. The words come from a computer transcript of the call and can be wrong. Not a safety system.
      </footer>
    </main>
  );
}
