"use client";

import { LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { ErrorNotice } from "@/components/ui/ErrorNotice";
import { Field, Input, Select } from "@/components/ui/Field";
import { api, asAppError } from "@/lib/client";
import { useDraft } from "@/lib/drafts";
import type { Sample } from "@/lib/samples";
import type { AppError } from "@/lib/types";

const LINE = { clear: "clear line", phone: "phone line", noisy: "noisy phone line" };

export function NewCallForm({ samples, checklists, staff, demo }: { samples: Sample[]; checklists: { id: string; name: string; count: number }[]; staff: { id: string; name: string }[]; demo: boolean }) {
  const router = useRouter();
  const [kind, setKind] = useState<"sample" | "upload">("sample");
  const [slug, setSlug] = useState(samples[0]?.slug ?? "");
  const [picked, setPicked] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const [title, setTitle, forgetTitle] = useDraft("new-call-title");
  const [file, setFile] = useState<File | null>(null);
  const [consent, setConsent] = useState(false);
  const [staffId, setStaffId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AppError | null>(null);
  // A sample brings its own checklist, until the person picks another one.
  const suggested = kind === "sample" ? samples.find((s) => s.slug === slug)?.checklist : undefined;
  const checklist = picked ?? (checklists.some((c) => c.id === suggested) ? suggested! : (checklists[0]?.id ?? ""));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const form = new FormData();
    form.set("checklist", checklist);
    form.set("staff", staffId);
    if (kind === "sample") {
      form.set("sample", slug);
      if (live) form.set("live", "yes");
    } else {
      form.set("title", title);
      if (file) form.set("audio", file);
      if (consent) form.set("consent", "yes");
    }
    try {
      const { id } = await api<{ id: string }>("/api/calls", { method: "POST", body: form }, 180_000);
      if (kind === "upload") forgetTitle();
      router.push(`/calls/${id}`);
    } catch (err) {
      setError(asAppError(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <div className="flex min-w-0 flex-col gap-6 rounded-[16px] bg-paper p-6 md:p-8">
        <fieldset className="flex flex-wrap gap-2">
          <legend className="mb-2 text-[14px] font-medium">What do you want to add?</legend>
          {(["sample", "upload"] as const).map((k) => (
            <label key={k} className={`cursor-pointer rounded-full border px-5 py-2.5 text-[15px] font-medium has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink ${kind === k ? "border-ink bg-cream" : "border-fog"}`}>
              <input type="radio" name="kind" className="sr-only" checked={kind === k} onChange={() => setKind(k)} />
              {k === "sample" ? "A made-up sample call" : "Your own recording"}
            </label>
          ))}
        </fieldset>

        {kind === "sample" ? (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-[14px] font-medium">Sample calls. The people and the voices are made up.</legend>
            {samples.map((s) => (
              <label key={s.slug} className={`flex cursor-pointer gap-3 rounded-[12px] border p-4 has-focus-visible:outline-2 has-focus-visible:outline-ink ${slug === s.slug ? "border-ink bg-cream" : "border-fog hover:bg-cream/60"}`}>
                <input type="radio" name="sample" className="mt-1 h-4 w-4 shrink-0 accent-ink" checked={slug === s.slug} onChange={() => setSlug(s.slug)} />
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-[16px] font-medium">{s.title}</span>
                  <span className="text-[14px] text-graphite">{s.about}</span>
                  <span className="text-[12px] text-graphite">
                    {s.seconds} seconds, {LINE[s.line]}
                  </span>
                </span>
              </label>
            ))}
          </fieldset>
        ) : (
          <div className="flex flex-col gap-5">
            {demo ? <ErrorNotice error={{ title: "Demo mode", message: "Your own recording needs Sully keys. Add SULLY_ACCOUNT_ID and SULLY_API_KEY to .env.local, or use a sample call." }} /> : null}
            <Field label="Title" htmlFor="title" hint="Do not put a patient's name in the title.">
              <Input id="title" value={title} maxLength={100} onChange={(e) => setTitle(e.target.value)} placeholder="For example: Refill call, Monday morning" />
            </Field>
            <Field label="Recording" htmlFor="audio" hint="MP3, WAV, FLAC, OGG or WebM, at most 50 MB. Files from an iPhone (.m4a) do not work: save them as MP3 first.">
              <Input id="audio" type="file" accept=".mp3,.wav,.flac,.ogg,.webm,audio/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            </Field>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-5 rounded-[16px] bg-paper p-6">
          <Field label="Checklist" htmlFor="checklist">
            <Select id="checklist" value={checklist} onChange={(e) => setPicked(e.target.value)}>
              {checklists.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.count} item{c.count === 1 ? "" : "s"})
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Front-desk staff member (optional)" htmlFor="staff" hint="They can see the review only after you finish it, and they can reply.">
            <Select id="staff" value={staffId} onChange={(e) => setStaffId(e.target.value)}>
              <option value="">Nobody</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </Field>
          {kind === "sample" && !demo ? (
            <label className="flex gap-3 text-[14px]">
              <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-ink" checked={live} onChange={(e) => setLive(e.target.checked)} />
              <span>Send it to Sully now (about 2 cents). Without this, the app uses the replies saved from an earlier run, for $0.</span>
            </label>
          ) : null}
        </div>

        <section aria-labelledby="notice" className="flex flex-col gap-3 rounded-[16px] bg-paper p-6 text-[14px]">
          <h2 id="notice" className="text-[16px] font-medium">
            Before you add a real call
          </h2>
          <ul className="flex list-disc flex-col gap-1.5 pl-5 text-graphite">
            <li>The caller and the staff member must know that the call is recorded and may be reviewed. In many places, both must agree.</li>
            <li>The laws on call recording and staff monitoring differ by state and country. Check yours, and the caller&apos;s.</li>
            <li>The recording goes to Sully Transcription and the words go to Sully M1. The app deletes the transcription job at Sully after the words are back. The recording and the words stay on this server until you delete them.</li>
          </ul>
          {kind === "upload" ? (
            <label className="flex gap-3 rounded-[12px] bg-cream p-3">
              <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-ink" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
              <span>The people on this call were told about the recording and the review, and we are allowed to do this.</span>
            </label>
          ) : (
            <p>The samples are made up, so they need no consent.</p>
          )}
        </section>

        {error ? <ErrorNotice error={error} /> : null}
        <Button type="submit" disabled={busy || (kind === "upload" && demo)}>
          {busy ? <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" strokeWidth={1.5} /> : null}
          {busy ? "Adding the call" : "Add the call"}
        </Button>
      </div>
    </form>
  );
}
