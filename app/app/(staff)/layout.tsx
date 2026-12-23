import { TopBar } from "@/components/TopBar";
import { getCurrentUser } from "@/lib/auth";
import { isDemoMode } from "@/lib/config";

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  return (
    <>
      <TopBar demo={isDemoMode()} user={user} />
      <main className="flex flex-1 flex-col">{children}</main>
      <footer className="mx-auto w-full max-w-[1200px] px-6 py-10 text-[14px] text-graphite print:hidden">
        Built on Sully Transcription and Sully M1. M1 points at lines, code checks that the lines are in the call, and a person confirms every item. This is a coaching aid. It is not for discipline or automatic decisions,
        and it is not a safety system. The laws on call recording and staff monitoring differ by state and country, so check yours.
      </footer>
    </>
  );
}
