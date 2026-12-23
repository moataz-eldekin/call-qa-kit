"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { ErrorNotice } from "@/components/ui/ErrorNotice";
import { Field, Input } from "@/components/ui/Field";
import { asAppError, postJson } from "@/lib/client";
import { useDraft } from "@/lib/drafts";
import type { AppError, Checklist } from "@/lib/types";

export function NewChecklist() {
  const router = useRouter();
  const [name, setName, forget] = useDraft("new-checklist");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AppError | null>(null);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { checklist } = await postJson<{ checklist: Checklist }>("/api/checklists", { name });
      forget();
      router.push(`/checklists/${checklist.id}`);
    } catch (err) {
      setError(asAppError(err));
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="mt-4 flex flex-col gap-4 rounded-[16px] bg-paper p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <Field label="New checklist" htmlFor="new-name">
            <Input id="new-name" value={name} maxLength={80} placeholder="For example: Test results call" onChange={(e) => setName(e.target.value)} />
          </Field>
        </div>
        <Button type="submit" variant="secondary" disabled={busy || !name.trim()}>
          {busy ? "Adding" : "Add"}
        </Button>
      </div>
      {error ? <ErrorNotice error={error} /> : null}
    </form>
  );
}
