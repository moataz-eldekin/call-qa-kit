import { connection } from "next/server";
import { PageHeading } from "@/components/ui/Card";
import { requirePageUser } from "@/lib/auth";
import { STATUS_LABELS, STATUSES } from "@/lib/review";
import { listCalls, listChecklists } from "@/lib/store";
import { teamView } from "@/lib/team";

export default async function TeamPage() {
  await connection();
  await requirePageUser("supervisor", "admin");
  const lists = teamView(await listCalls(), await listChecklists());
  return (
    <div className="flex flex-1 flex-col">
      <section className="mx-auto w-full max-w-[1200px] px-6 pt-10 pb-12">
        <PageHeading before="What the team can" highlight="work on">
          Finished reviews only, counted for each checklist item. There are no names here, on purpose: this page is for coaching the team, not for comparing people.
        </PageHeading>
      </section>
      <section className="flex-1 bg-cream">
        <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-8 px-4 py-12 sm:px-6">
          {lists.length === 0 ? <p className="rounded-[16px] bg-paper p-8 text-graphite">No finished review yet. A review counts here after a person has confirmed every item.</p> : null}
          {lists.map((l) => (
            <section key={l.id} aria-label={l.name} className="flex flex-col gap-4 rounded-[16px] bg-paper p-5 md:p-8">
              <div>
                <h2 className="text-[22px] font-medium tracking-[-0.02em]">{l.name}</h2>
                <p className="text-[14px] text-graphite">
                  {l.reviews} finished review{l.reviews === 1 ? "" : "s"}.{l.reviews < 10 ? " That is a small number, so read it with care." : ""}
                </p>
              </div>
              <ul className="flex flex-col">
                {l.rows.map((r) => (
                  <li key={r.key} className="grid gap-3 border-t border-fog py-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-center md:gap-8">
                    <div>
                      <p className="text-[16px]">{r.question}</p>
                      {r.current ? null : <p className="text-[13px] text-graphite">Older wording of this item</p>}
                      <p className="text-[13px] text-graphite">{r.suggested ? `A person changed M1's suggestion in ${r.changed} of ${r.suggested} review${r.suggested === 1 ? "" : "s"}.` : "M1 had no suggestion here."}</p>
                    </div>
                    <dl className="grid grid-cols-4 gap-2 text-center">
                      {STATUSES.map((s) => (
                        <div key={s} className="flex w-full flex-col-reverse justify-end rounded-[8px] bg-cream px-2 py-2 md:w-[92px]">
                          <dt className="text-[12px] leading-tight text-graphite">{STATUS_LABELS[s]}</dt>
                          <dd className="text-[18px] font-medium tabular-nums">{r.counts[s]}</dd>
                        </div>
                      ))}
                    </dl>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </section>
    </div>
  );
}
