"use client";

import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { ErrorNotice } from "@/components/ui/ErrorNotice";
import { Field, Input, Textarea } from "@/components/ui/Field";
import { api, asAppError, sendJson } from "@/lib/client";
import { useDraft } from "@/lib/drafts";
import { useFocusAfter } from "@/lib/live";
import type { AppError, Checklist } from "@/lib/types";

/** The form as text. `met` is one thing on each line. `rev` is the version that this text was started from. */
type Form = { rev: number; name: string; items: { id: string; question: string; met: string; na: string }[] };
const toForm = (l: Checklist): Form => ({ rev: l.rev, name: l.name, items: l.items.map((i) => ({ id: i.id, question: i.question, met: i.met.join("\n"), na: i.na })) });

export function ChecklistEditor({ saved: loaded }: { saved: Checklist }) {
  const router = useRouter();
  const [mine, setMine] = useState(loaded); // what this page saved last
  const saved = mine.rev > loaded.rev ? mine : loaded;
  const savedText = JSON.stringify(toForm(saved));
  const [text, setText, forget] = useDraft(`checklist:${saved.id}`, savedText);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AppError | null>(null);
  const [done, setDone] = useState(false);
  const status = useFocusAfter<HTMLSpanElement>(busy);
  const form = JSON.parse(text) as Form;
  const changed = text !== savedText;

  const put = (next: Form) => {
    setDone(false);
    setText(JSON.stringify(next));
  };
  const setItem = (k: number, change: Partial<Form["items"][number]>) => put({ ...form, items: form.items.map((i, j) => (j === k ? { ...i, ...change } : i)) });
  const move = (k: number, by: number) => {
    const items = [...form.items];
    [items[k], items[k + by]] = [items[k + by], items[k]];
    put({ ...form, items });
  };

  async function save() {
    const sent = text;
    setBusy(true);
    setError(null);
    try {
      const body = { rev: form.rev, name: form.name, items: form.items.map((i) => ({ ...i, met: i.met.split("\n") })) };
      const { checklist } = await sendJson<{ checklist: Checklist }>(`/api/checklists/${saved.id}`, "PUT", body);
      setMine(checklist);
      forget(sent);
      setDone(true);
      router.refresh();
    } catch (err) {
      setError(asAppError(err));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm(`Delete the checklist "${saved.name}"? Calls that used it keep their own copy.`)) return;
    setBusy(true);
    try {
      await api(`/api/checklists/${saved.id}`, { method: "DELETE" });
      forget();
      router.push("/checklists");
      router.refresh();
    } catch (err) {
      setError(asAppError(err));
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-1 flex-col bg-cream">
      <div className="mx-auto flex w-full max-w-[900px] flex-col gap-5 px-4 py-10 sm:px-6">
        <Link href="/checklists" className="text-[14px] text-graphite underline-offset-4 hover:underline">
          All checklists
        </Link>
        <div className="rounded-[16px] bg-paper p-5 md:p-6">
          <Field label="Name of the checklist" htmlFor="name" hint="A change counts for calls that you add from now on. Calls that are already here keep the checklist they had.">
            <Input id="name" value={form.name} maxLength={80} onChange={(e) => put({ ...form, name: e.target.value })} />
          </Field>
        </div>
        <ol className="flex flex-col gap-4">
          {form.items.map((item, k) => (
            <li key={item.id} className="flex flex-col gap-4 rounded-[16px] bg-paper p-5 md:p-6">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[16px] font-medium">Item {k + 1}</h2>
                <div className="flex gap-1">
                  <IconButton label={`Move item ${k + 1} up`} disabled={k === 0} onClick={() => move(k, -1)}>
                    <ArrowUp aria-hidden className="h-4 w-4" strokeWidth={1.5} />
                  </IconButton>
                  <IconButton label={`Move item ${k + 1} down`} disabled={k === form.items.length - 1} onClick={() => move(k, 1)}>
                    <ArrowDown aria-hidden className="h-4 w-4" strokeWidth={1.5} />
                  </IconButton>
                  <IconButton label={`Remove item ${k + 1}`} disabled={form.items.length === 1} onClick={() => put({ ...form, items: form.items.filter((_, j) => j !== k) })}>
                    <Trash2 aria-hidden className="h-4 w-4" strokeWidth={1.5} />
                  </IconButton>
                </div>
              </div>
              <Field label="Question" htmlFor={`q-${k}`}>
                <Input id={`q-${k}`} value={item.question} maxLength={200} onChange={(e) => setItem(k, { question: e.target.value })} />
              </Field>
              <Field label="What counts as met" htmlFor={`m-${k}`} hint="One thing on each line, at most 5. All of them are needed for Met. Some of them give Partly met.">
                <Textarea id={`m-${k}`} rows={Math.max(2, item.met.split("\n").length)} value={item.met} onChange={(e) => setItem(k, { met: e.target.value })} />
              </Field>
              <Field label="When it does not apply" htmlFor={`n-${k}`} hint="Leave this empty when the item always applies.">
                <Textarea id={`n-${k}`} rows={2} maxLength={300} value={item.na} onChange={(e) => setItem(k, { na: e.target.value })} />
              </Field>
            </li>
          ))}
        </ol>
        <div>
          <Button variant="secondary" size="sm" disabled={form.items.length >= 20} onClick={() => put({ ...form, items: [...form.items, { id: `new-${form.items.length}-${text.length}`, question: "", met: "", na: "" }] })}>
            <Plus aria-hidden className="h-4 w-4" strokeWidth={1.5} />
            Add an item
          </Button>
        </div>
        {error ? <ErrorNotice error={error} /> : null}
        <div className="sticky bottom-0 -mx-4 flex flex-wrap items-center gap-3 border-t border-fog bg-cream px-4 py-4 sm:mx-0 sm:px-0">
          <Button disabled={busy || !changed} onClick={() => void save()}>
            {busy ? "Saving" : "Save"}
          </Button>
          <Button variant="secondary" disabled={busy || !changed} onClick={() => window.confirm("Throw away your changes and load the saved version?") && (forget(), setError(null), router.refresh())}>
            Load the saved version
          </Button>
          <span ref={status} tabIndex={-1} role="status" className="text-[14px] text-graphite">
            {changed ? "You have changes that are not saved." : done ? "Saved." : ""}
          </span>
          <span className="flex-1" />
          <Button variant="ghost" disabled={busy} onClick={() => void remove()}>
            Delete this checklist
          </Button>
        </div>
      </div>
    </div>
  );
}

function IconButton({ label, children, ...props }: { label: string; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} className="rounded-full border border-fog p-2 hover:bg-cream disabled:opacity-40" {...props}>
      {children}
    </button>
  );
}
