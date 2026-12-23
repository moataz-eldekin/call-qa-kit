/**
 * Who is logged in, and what they may do.
 *   admin        manages accounts and checklists, sees every call, changes no review
 *   supervisor   adds calls, confirms reviews, edits checklists, sees the team page
 *   staff        sees their own calls after the review is confirmed, and can reply
 */
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Refusal } from "./http";
import { withoutStoppedRun } from "./pipeline";
import { canView } from "./review";
import { readSessionToken, SESSION_COOKIE } from "./session";
import { getCall, getUser } from "./store";
import type { CallRecord, Role, User } from "./types";

export { canView };

export async function getCurrentUser(): Promise<User | null> {
  const id = readSessionToken((await cookies()).get(SESSION_COOKIE)?.value);
  return id ? ((await getUser(id)) ?? null) : null;
}

/** For pages: goes to the login page, or home when the role is not allowed. */
export async function requirePageUser(...roles: Role[]): Promise<User> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (roles.length && !roles.includes(user.role)) redirect("/");
  return user;
}

/** For API routes: throws a Refusal (401 or 403). */
export async function requireApiUser(...roles: Role[]): Promise<User> {
  const user = await getCurrentUser();
  if (!user) throw new Refusal(401, { title: "Please log in", message: "Your session has ended. Log in again in another tab, then come back here. Your text is still on this page." });
  if (roles.length && !roles.includes(user.role)) throw new Refusal(403, { title: "Not allowed", message: "Your account cannot do this." });
  return user;
}

/** The call as this user may see it. Staff do not get the API calls or the change log. */
export function viewFor(user: User, call: CallRecord): CallRecord {
  const c = withoutStoppedRun(call);
  return user.role === "staff" ? { ...c, calls: [], log: [], jobsAtSully: undefined } : c;
}

export async function requireCall(id: string): Promise<{ user: User; call: CallRecord }> {
  const user = await requireApiUser();
  const call = await getCall(id);
  if (!call || !canView(user, call)) throw new Refusal(404, { title: "Not found", message: "This call does not exist, or its review is not ready for you to see." });
  return { user, call };
}
