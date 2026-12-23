import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { NewChecklist } from "@/components/checklists/NewChecklist";
import { PageHeading } from "@/components/ui/Card";
import { requirePageUser } from "@/lib/auth";
import { listChecklists } from "@/lib/store";

export default async function ChecklistsPage() {
  await connection();
  await requirePageUser("supervisor", "admin");
  const lists = await listChecklists();
  return (
    <div className="flex flex-1 flex-col">
      <section className="mx-auto w-full max-w-[1200px] px-6 pt-10 pb-12">
        <PageHeading before="Your" highlight="checklists">
          Each item has a question, what counts as met, and when it does not apply. M1 reads exactly these words, so write them the way you would explain them to a new colleague.
        </PageHeading>
      </section>
      <section className="flex-1 bg-cream">
        <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-3 px-6 py-12">
          {lists.map((l) => (
            <Link key={l.id} href={`/checklists/${l.id}`} className="flex items-center justify-between gap-4 rounded-[16px] bg-paper p-5 hover:brightness-[0.98]">
              <span>
                <span className="block text-[18px] font-medium">{l.name}</span>
                <span className="text-[14px] text-graphite">
                  {l.items.length} item{l.items.length === 1 ? "" : "s"}
                  {l.updatedBy ? `, last saved by ${l.updatedBy}` : ""}
                </span>
              </span>
              <ArrowRight aria-hidden className="h-4 w-4 shrink-0" strokeWidth={1.5} />
            </Link>
          ))}
          <NewChecklist />
        </div>
      </section>
    </div>
  );
}
