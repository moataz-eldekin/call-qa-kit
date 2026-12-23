import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { PrintView } from "@/components/call/PrintView";
import { canView, requirePageUser, viewFor } from "@/lib/auth";
import { getClinic } from "@/lib/clinic";
import { NOT_CONFIRMED_LABEL } from "@/lib/review";
import { getCall } from "@/lib/store";

/** The browser keeps this title with an old copy of the page, so it never says that a review is finished. PrintView sets the real one. */
export async function generateMetadata(props: PageProps<"/print/[id]">): Promise<Metadata> {
  const user = await requirePageUser();
  const call = await getCall((await props.params).id);
  return { title: call && canView(user, call) ? `${NOT_CONFIRMED_LABEL}: ${call.title}` : "Not found" };
}

export default async function PrintPage(props: PageProps<"/print/[id]">) {
  await connection();
  const user = await requirePageUser();
  const call = await getCall((await props.params).id);
  if (!call || !canView(user, call)) notFound();
  return <PrintView key={call.id} initial={viewFor(user, call)} clinic={getClinic().name} />;
}
