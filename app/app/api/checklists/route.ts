import { requireApiUser } from "@/lib/auth";
import { answer, readJsonBody, textField } from "@/lib/http";
import { createChecklist } from "@/lib/store";

/** POST /api/checklists {name}: a new checklist with one item to fill in. */
export async function POST(request: Request) {
  return answer(async () => {
    const user = await requireApiUser("supervisor", "admin");
    return { checklist: await createChecklist(textField((await readJsonBody(request)).name, "The name", 80, true), user.name) };
  });
}
