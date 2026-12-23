import { ArrowRight, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { LocalTime } from "@/components/LocalDay";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import { PageHeading } from "@/components/ui/Card";
import { canView, requirePageUser } from "@/lib/auth";
import { isRunning } from "@/lib/pipeline";
import { byUrgency, DRAFT_LABEL, isFinal, leftToConfirm, urgentState } from "@/lib/review";
import { listCalls } from "@/lib/store";
import type { CallRecord } from "@/lib/types";

/** What a person should do next with this call, in a few words. No scores in the list. */
function next(c: CallRecord): string {
  if (isRunning(c)) return "Sully is working on it";
  if (c.state === "failed") return "The transcription failed. Open it to try again";
  if (!c.whoBy) return "Say who is who";
  if (isFinal(c)) return `Reviewed by ${c.finished!.by}`;
  const left = leftToConfirm(c);
  return left ? `${left} of ${c.items.length + 1} to confirm` : "All confirmed. Finish the review";
}

export default async function HomePage() {
  await connection();
  const user = await requirePageUser();
  const staff = user.role === "staff";
  const calls = (await listCalls()).filter((c) => canView(user, c)).sort(staff ? (a, b) => b.createdAt.localeCompare(a.createdAt) : byUrgency);

  return (
    <div className="flex flex-col">
      <section className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 px-6 pt-10 pb-12 md:flex-row md:items-end md:justify-between">
        <PageHeading before={staff ? "Your reviewed" : "Calls to"} highlight={staff ? "calls" : "review"}>
          {staff
            ? "These reviews are finished: a person listened and confirmed every item. Open one to hear the lines and to write back."
            : "M1 points at the lines that show each item. You listen and confirm. Nothing here is a result until a person has confirmed every item."}
        </PageHeading>
        {user.role === "supervisor" ? <ButtonLink href="/calls/new">Add a call</ButtonLink> : null}
      </section>
      <section className="flex-1 bg-cream">
        <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-4 px-6 py-12">
          {calls.length === 0 ? (
            <div className="rounded-[16px] bg-paper p-8 text-graphite">{staff ? "There is no finished review of your calls yet." : user.role === "supervisor" ? "No calls yet. Add a recording, or start with a made-up sample call." : "No calls yet. A supervisor adds them."}</div>
          ) : (
            <ul className="flex flex-col gap-3">
              {calls.map((c) => {
                const u = staff || !c.whoBy ? undefined : urgentState(c);
                const final = isFinal(c);
                return (
                  <li key={c.id}>
                    <Link href={`/calls/${c.id}`} className={`flex flex-col gap-3 rounded-[16px] bg-paper p-5 transition hover:brightness-[0.98] md:flex-row md:items-center md:justify-between ${u === "tell" ? "outline-2 -outline-offset-2 outline-ink" : ""}`}>
                      <span className="flex min-w-0 flex-col gap-1.5">
                        <span className="text-[18px] font-medium">{c.title}</span>
                        <span className="text-[14px] text-graphite">
                          {c.checklist.name}, added <LocalTime iso={c.createdAt} />
                          {c.replies.length ? `, ${c.replies.length} repl${c.replies.length === 1 ? "y" : "ies"}` : ""}
                        </span>
                      </span>
                      <span className="flex flex-wrap items-center gap-2">
                        {u === "tell" ? (
                          <Badge tone="ink">
                            <TriangleAlert aria-hidden className="h-3.5 w-3.5" strokeWidth={1.5} />
                            Tell someone now
                          </Badge>
                        ) : null}
                        {u === "unknown" && !isRunning(c) ? <Badge tone="ink">Not checked for urgent words</Badge> : null}
                        {u === "handed_off" ? <Badge tone="sky">Urgent words, hand-off found</Badge> : null}
                        <Badge tone={final ? "fog" : "outline"}>{final ? "Reviewed" : DRAFT_LABEL}</Badge>
                        <span className="text-[14px] text-graphite">{next(c)}</span>
                        <ArrowRight aria-hidden className="h-4 w-4" strokeWidth={1.5} />
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
          {staff ? null : (
            <p className="max-w-3xl text-[14px] text-graphite">
              &ldquo;Tell someone now&rdquo; means that the caller seems to describe something urgent and the call shows no hand-off. It is not a safety system: it reads recordings after the call, and it can miss things.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
