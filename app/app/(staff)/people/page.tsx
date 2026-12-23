import { connection } from "next/server";
import { PeopleManager } from "@/components/people/PeopleManager";
import { PageHeading } from "@/components/ui/Card";
import { requirePageUser } from "@/lib/auth";
import { listUsers } from "@/lib/store";

export default async function PeoplePage() {
  await connection();
  await requirePageUser("admin");
  return (
    <div className="flex flex-1 flex-col">
      <section className="mx-auto w-full max-w-[1200px] px-6 pt-10 pb-12">
        <PageHeading before="Who can" highlight="log in">
          Supervisors add and review calls. Front-desk staff see only their own finished reviews.
        </PageHeading>
      </section>
      <section className="flex-1 bg-cream">
        <div className="mx-auto w-full max-w-[1200px] px-4 py-12 sm:px-6">
          <PeopleManager people={await listUsers()} />
        </div>
      </section>
    </div>
  );
}
