import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ChecklistEditor } from "@/components/checklists/ChecklistEditor";
import { requirePageUser } from "@/lib/auth";
import { getChecklist } from "@/lib/store";

export default async function ChecklistPage(props: PageProps<"/checklists/[id]">) {
  await connection();
  await requirePageUser("supervisor", "admin");
  const list = await getChecklist((await props.params).id);
  if (!list) notFound();
  return <ChecklistEditor key={`${list.id}:${list.rev}`} saved={list} />;
}
