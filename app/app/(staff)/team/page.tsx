import { connection } from "next/server";
import { TeamTables } from "@/components/TeamTables";
import { PageHeading } from "@/components/ui/Card";
import { requirePageUser } from "@/lib/auth";
import { listCalls, listChecklists } from "@/lib/store";
import { teamView } from "@/lib/team";

export default async function TeamPage() {
  await connection();
  await requirePageUser("supervisor", "admin");
  return (
    <div className="flex flex-1 flex-col">
      <section className="mx-auto w-full max-w-[1200px] px-6 pt-10 pb-12">
        <PageHeading before="What the team can" highlight="work on">
          Finished reviews only, counted for each checklist item. There are no names here, on purpose: this page is for coaching the team, not for comparing people.
        </PageHeading>
      </section>
      <section className="flex-1 bg-cream">
        <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-8 px-4 py-12 sm:px-6">
          <TeamTables initial={teamView(await listCalls(), await listChecklists())} />
        </div>
      </section>
    </div>
  );
}
