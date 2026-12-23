import { PhoneCall } from "lucide-react";
import Link from "next/link";
import type { User } from "@/lib/types";
import { DemoBadge } from "./ui/Badge";
import { buttonClass } from "./ui/Button";

const ROLE = { admin: "Admin", supervisor: "Supervisor", staff: "Front-desk staff" };

export function TopBar({ demo, user }: { demo: boolean; user: User | null }) {
  const links = !user ? [] : user.role === "staff" ? [["/", "My calls"]] : [["/", "Calls"], ["/team", "Team"], ["/checklists", "Checklists"], ...(user.role === "admin" ? [["/people", "People"]] : [])];
  return (
    <header className="bg-paper print:hidden">
      <div className="mx-auto flex w-full max-w-[1200px] flex-wrap items-center justify-between gap-4 px-6 py-5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Link href="/" className="flex items-center gap-2 text-[18px] font-medium tracking-[-0.02em] whitespace-nowrap">
            <PhoneCall aria-hidden className="h-5 w-5" strokeWidth={1.5} />
            Front-desk call QA
          </Link>
          {demo ? <DemoBadge /> : null}
        </div>
        {user ? (
          <nav aria-label="Main" className="flex flex-wrap items-center gap-x-6 gap-y-3 md:gap-x-8">
            {links.map(([href, label]) => (
              <Link key={href} href={href} className="text-[16px] underline-offset-4 hover:underline">
                {label}
              </Link>
            ))}
            <span className="text-[14px] text-graphite">{user.name === ROLE[user.role] ? user.name : `${user.name}, ${ROLE[user.role].toLowerCase()}`}</span>
            <form action="/api/auth/logout" method="post">
              <button type="submit" className="text-[14px] underline-offset-4 hover:underline">
                Log out
              </button>
            </form>
            {user.role === "supervisor" ? (
              <Link href="/calls/new" className={buttonClass("primary", "sm")}>
                Add a call
              </Link>
            ) : null}
          </nav>
        ) : null}
      </div>
    </header>
  );
}
