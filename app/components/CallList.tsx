"use client";

import { ArrowRight, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { LocalTime } from "@/components/LocalDay";
import { NoAnswer } from "@/components/NoAnswer";
import { Badge } from "@/components/ui/Badge";
import { useLive } from "@/lib/live";
import { CHECKING, DRAFT_LABEL } from "@/lib/review";
import type { CallRow } from "@/lib/worklist";

const read = (a: unknown) => (a as { calls: CallRow[] }).calls;

export function CallList({ initial, empty }: { initial: CallRow[]; empty: string }) {
  const { data: calls, checked, problem, gone } = useLive("/api/calls", initial, read);
  if (gone) return <NoAnswer problem={problem!} gone />;
  return (
    <>
      {problem ? <NoAnswer problem={problem} /> : null}
      {calls.length === 0 ? (
        <div className="rounded-[16px] bg-paper p-8 text-graphite">{empty}</div>
      ) : (
        <ul className="flex flex-col gap-3">
          {calls.map((c) => (
            <li key={c.id}>
              <Link href={`/calls/${c.id}`} className={`flex flex-col gap-3 rounded-[16px] bg-paper p-5 transition hover:brightness-[0.98] md:flex-row md:items-center md:justify-between ${c.urgent === "tell" ? "outline-2 -outline-offset-2 outline-ink" : ""}`}>
                <span className="flex min-w-0 flex-col gap-1.5">
                  <span className="text-[18px] font-medium">{c.title}</span>
                  <span className="text-[14px] text-graphite">
                    {c.checklist}, added <LocalTime iso={c.createdAt} />
                    {c.replies ? `, ${c.replies} repl${c.replies === 1 ? "y" : "ies"}` : ""}
                  </span>
                </span>
                <span className="flex flex-wrap items-center gap-2">
                  {c.urgent === "tell" ? (
                    <Badge tone="ink">
                      <TriangleAlert aria-hidden className="h-3.5 w-3.5" strokeWidth={1.5} />
                      Tell someone now
                    </Badge>
                  ) : null}
                  {c.urgent === "unknown" ? <Badge tone="ink">Not checked for urgent symptoms</Badge> : null}
                  {c.urgent === "handed_off" ? <Badge tone="sky">Urgent words, hand-off found</Badge> : null}
                  {c.final && !checked ? (
                    <Badge tone="outline">{CHECKING}</Badge>
                  ) : (
                    <>
                      <Badge tone={c.final ? "fog" : "outline"}>{c.final ? "Reviewed" : DRAFT_LABEL}</Badge>
                      <span className="text-[14px] text-graphite">{c.next}</span>
                    </>
                  )}
                  <ArrowRight aria-hidden className="h-4 w-4" strokeWidth={1.5} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
