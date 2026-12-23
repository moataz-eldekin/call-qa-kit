import { requireApiUser } from "@/lib/auth";
import { answer } from "@/lib/http";
import { listCalls, listChecklists } from "@/lib/store";
import { teamView } from "@/lib/team";

/** GET /api/team: the numbers of the team page. Finished reviews only, no names. */
export async function GET() {
  return answer(async () => {
    await requireApiUser("supervisor", "admin");
    return { lists: teamView(await listCalls(), await listChecklists()) };
  });
}
