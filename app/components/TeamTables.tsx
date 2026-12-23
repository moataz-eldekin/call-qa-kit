"use client";

import { NoAnswer } from "@/components/NoAnswer";
import { useLive } from "@/lib/live";
import { CHECKING, STATUS_LABELS, STATUSES } from "@/lib/review";
import type { TeamList } from "@/lib/team";

const read = (a: unknown) => (a as { lists: TeamList[] }).lists;

/** Every number here comes from finished reviews, so no number is shown until the server has confirmed it. */
export function TeamTables({ initial }: { initial: TeamList[] }) {
  const { data: lists, checked, problem, gone } = useLive("/api/team", initial, read);
  if (gone) return <NoAnswer problem={problem!} gone />;
  return (
    <>
      {problem ? <NoAnswer problem={problem} /> : null}
      {lists.length === 0 ? <p className="rounded-[16px] bg-paper p-8 text-graphite">{checked ? "No finished review yet. A review counts here after a person has confirmed every item." : CHECKING}</p> : null}
      {lists.map((l) => (
        <section key={l.id} aria-label={l.name} className="flex flex-col gap-4 rounded-[16px] bg-paper p-5 md:p-8">
          <div>
            <h2 className="text-[22px] font-medium tracking-[-0.02em]">{l.name}</h2>
            <p className="text-[14px] text-graphite">{checked ? `${l.reviews} finished review${l.reviews === 1 ? "" : "s"}.${l.reviews < 10 ? " That is a small number, so read it with care." : ""}` : CHECKING}</p>
          </div>
          <ul className="flex flex-col">
            {l.rows.map((r) => (
              <li key={r.key} className="grid gap-3 border-t border-fog py-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-center md:gap-8">
                <div>
                  <p className="text-[16px]">{r.question}</p>
                  {r.current ? null : <p className="text-[13px] text-graphite">Older wording of this item</p>}
                  <p className="text-[13px] text-graphite">{!checked ? CHECKING : r.suggested ? `A person changed M1's suggestion in ${r.changed} of ${r.suggested} review${r.suggested === 1 ? "" : "s"}.` : "M1 had no suggestion here."}</p>
                </div>
                <dl className="grid grid-cols-4 gap-2 text-center">
                  {STATUSES.map((s) => (
                    <div key={s} className="flex w-full flex-col-reverse justify-end rounded-[8px] bg-cream px-2 py-2 md:w-[92px]">
                      <dt className="text-[12px] leading-tight text-graphite">{STATUS_LABELS[s]}</dt>
                      <dd className="text-[18px] font-medium tabular-nums">{checked ? r.counts[s] : "..."}</dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
