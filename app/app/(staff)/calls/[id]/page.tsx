import { notFound } from "next/navigation";
import { connection } from "next/server";
import { CallView } from "@/components/call/CallView";
import { canView, requirePageUser, viewFor } from "@/lib/auth";
import { isDemoMode } from "@/lib/config";
import { getCall } from "@/lib/store";

export default async function CallPage(props: PageProps<"/calls/[id]">) {
  await connection();
  const user = await requirePageUser();
  const call = await getCall((await props.params).id);
  if (!call || !canView(user, call)) notFound();
  return <CallView key={call.id} initial={viewFor(user, call)} role={user.role} userId={user.id} demo={isDemoMode()} />;
}
