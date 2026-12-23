import { connection } from "next/server";
import { NewCallForm } from "@/components/call/NewCallForm";
import { PageHeading } from "@/components/ui/Card";
import { requirePageUser } from "@/lib/auth";
import { isDemoMode } from "@/lib/config";
import { listSamples } from "@/lib/samples";
import { listChecklists, listUsers } from "@/lib/store";

export default async function NewCallPage() {
  await connection();
  await requirePageUser("supervisor");
  const [samples, checklists, staff] = await Promise.all([listSamples(), listChecklists(), listUsers("staff")]);
  return (
    <div className="flex flex-1 flex-col">
      <section className="mx-auto w-full max-w-[1200px] px-6 pt-10 pb-12">
        <PageHeading before="Add a" highlight="call">
          Upload a recorded phone call, or start with a made-up sample. Choose the checklist to use.
        </PageHeading>
      </section>
      <section className="flex-1 bg-cream">
        <div className="mx-auto w-full max-w-[1200px] px-6 py-12">
          <NewCallForm samples={samples} checklists={checklists.map(({ id, name, items }) => ({ id, name, count: items.length }))} staff={staff.map(({ id, name }) => ({ id, name }))} demo={isDemoMode()} />
        </div>
      </section>
    </div>
  );
}
