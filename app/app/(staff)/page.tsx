import { connection } from "next/server";
import { CallList } from "@/components/CallList";
import { ButtonLink } from "@/components/ui/Button";
import { PageHeading } from "@/components/ui/Card";
import { requirePageUser } from "@/lib/auth";
import { listCalls } from "@/lib/store";
import { callRows } from "@/lib/worklist";

export default async function HomePage() {
  await connection();
  const user = await requirePageUser();
  const staff = user.role === "staff";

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
          <CallList initial={callRows(user, await listCalls())} empty={staff ? "There is no finished review of your calls yet." : user.role === "supervisor" ? "No calls yet. Add a recording, or start with a made-up sample call." : "No calls yet. A supervisor adds them."} />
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
