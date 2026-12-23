import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { LocalDay } from "@/components/LocalDay";
import { PrintBar } from "@/components/call/PrintBar";
import { canView, requirePageUser } from "@/lib/auth";
import { getClinic } from "@/lib/clinic";
import { asText, reviewLabel, rows, totalText } from "@/lib/output";
import { DRAFT_LABEL, isFinal } from "@/lib/review";
import { getCall } from "@/lib/store";

/** The browser uses the page title as the file name of a PDF, so a draft says so there too. */
export async function generateMetadata(props: PageProps<"/print/[id]">): Promise<Metadata> {
  const user = await requirePageUser();
  const call = await getCall((await props.params).id);
  return { title: call && canView(user, call) ? `${isFinal(call) ? "Review" : DRAFT_LABEL}: ${call.title}` : "Not found" };
}

export default async function PrintPage(props: PageProps<"/print/[id]">) {
  await connection();
  const user = await requirePageUser();
  const call = await getCall((await props.params).id);
  if (!call || !canView(user, call)) notFound();
  const final = isFinal(call);
  const clinic = getClinic();
  return (
    <main className="mx-auto flex w-full max-w-[800px] flex-col gap-6 px-6 py-8 print:px-0 print:py-8">
      <PrintBar text={asText(call)} backHref={`/calls/${call.id}`} />
      {/* A fixed line repeats at the top of every printed page. */}
      {final ? null : <p className="fixed inset-x-0 top-0 hidden bg-paper py-1 text-center text-[14px] font-semibold print:block">{DRAFT_LABEL}</p>}
      <header className="flex flex-col gap-2">
        <p className="text-[14px] text-graphite">{clinic.name}</p>
        <h1 className="text-[26px] leading-tight font-medium break-words">Call review: {call.title}</h1>
        <p className="text-[14px]">
          Checklist: {call.checklist.name}. Call added on <LocalDay iso={call.createdAt} />.{call.staff ? ` Front desk: ${call.staff.name}.` : ""}
        </p>
        <p className={`rounded-[4px] border-2 px-4 py-3 text-[16px] ${final ? "border-fog" : "border-ink font-semibold"}`}>
          {final ? `${reviewLabel(call)}. ` : ""}
          {totalText(call)}
        </p>
      </header>
      <ol className="flex flex-col">
        {rows(call).map((r, i) => (
          <li key={i} className="flex break-inside-avoid flex-col gap-1.5 border-t border-fog py-4 text-[14px]">
            <div className="flex flex-col gap-1 sm:flex-row sm:justify-between sm:gap-6">
              <p className="font-medium">{r.question}</p>
              <p className={`sm:max-w-[45%] sm:text-right ${r.confirmed ? "font-medium" : "italic"}`}>{r.result}</p>
            </div>
            {r.shown.length ? (
              <ul className="flex flex-col gap-0.5 text-graphite">
                {r.shown.map((s, k) => (
                  <li key={k}>{s}</li>
                ))}
              </ul>
            ) : null}
            {r.note ? <p className="whitespace-pre-wrap">Note: {r.note}</p> : null}
            {r.confirmed ? <p className="text-[12px] text-graphite">Confirmed by {r.by}</p> : null}
          </li>
        ))}
      </ol>
      <footer className="border-t border-fog pt-4 text-[12px] text-graphite">
        {reviewLabel(call)}. A coaching aid, not for discipline or automatic decisions. The words come from a computer transcript of the call and can be wrong. Not a safety system.
      </footer>
    </main>
  );
}
