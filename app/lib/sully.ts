/**
 * Sully API client:
 *   POST, GET, DELETE /v2/audio/transcriptions   Sully Transcription: words with time, voice and confidence
 *   POST /openai/v1/chat/completions             Sully M1
 *
 * - Server only. The keys never reach the browser.
 * - Plain fetch, so each request maps one to one to the curl in the Sully docs.
 * - Nothing billable is ever sent twice without a person asking for it.
 * - Every request is recorded as an ApiCall for the API calls panel.
 */
import { randomUUID } from "node:crypto";
import { getSullyConfig, PRICES } from "./config";
import { describeSullyError } from "./errors";
import type { ApiCall, AppError, Word } from "./types";

export const TRANSCRIPTIONS_PATH = "/v2/audio/transcriptions";
export const M1_PATH = "/openai/v1/chat/completions";
const TIMEOUT_MS = 120_000;
const PREVIEW = 6_000;

/** Thrown for any failed Sully request. Carries a message that is safe to show, and the recorded calls. */
export class SullyError extends Error {
  constructor(
    public appError: AppError,
    public calls: ApiCall[],
  ) {
    super(appError.message);
  }
}

// ---------- Transcription ----------

type SullyWord = { word: string; punctuated_word?: string; start?: number; end?: number; confidence?: number; speaker?: number };
type Job = { id: string; status: "pending" | "processing" | "completed" | "failed"; result?: { error?: string; channels?: { words?: SullyWord[] }[] }; error?: { message?: string } };

/** Told when a job starts to exist at Sully, and when Sully has confirmed that it is gone. */
export type JobTracker = { created: (id: string) => Promise<unknown>; deleted: (id: string) => Promise<unknown> };

/** curl does not know the audio types, and Sully refuses a file without one ("Unsupported audio file type"). */
export function uploadForm(name: string, mime: string): string[] {
  return [`--form "audio=@${name};type=${mime}"`, `--form "language=en"`, `--form "dictation=false"`];
}

/** Create the job, poll until it is done, then delete it at Sully. The create is the only billable request. */
export async function transcribe(audio: Buffer, name: string, mime: string, waitMs: number, jobs?: JobTracker): Promise<{ words: Word[]; calls: ApiCall[] }> {
  const config = requireKeys("Transcription");
  const calls: ApiCall[] = [];
  const form = new FormData();
  form.append("audio", new Blob([new Uint8Array(audio)], { type: mime }), name);
  form.append("language", "en");
  form.append("dictation", "false");
  const created = await send<{ data?: { id?: string } }>(
    baseCall("POST", TRANSCRIPTIONS_PATH, `Transcribe ${name}`, `multipart/form-data: audio=@${name}, language=en, dictation=false`, curl("POST", TRANSCRIPTIONS_PATH, uploadForm(name, mime))),
    { method: "POST", headers: auth(config), body: form },
    calls,
  );
  const id = created.data?.id;
  if (!id) throw new SullyError({ title: "Unexpected response", message: "Sully Transcription returned no job id." }, calls);

  const deadline = Date.now() + waitMs;
  const path = `${TRANSCRIPTIONS_PATH}/${id}`;
  try {
    await jobs?.created(id);
    for (;;) {
      await new Promise((r) => setTimeout(r, 2000));
      const poll: ApiCall[] = [];
      const got = await send<{ data?: Job }>(baseCall("GET", path, "Read the result", undefined, curl("GET", path)), { headers: auth(config) }, poll).catch((err) => {
        if (err instanceof SullyError) throw new SullyError(err.appError, [...calls, ...err.calls]);
        throw err;
      });
      const job = got.data;
      if (job?.status === "completed") {
        calls.push(poll[0]); // only the last check is kept
        const words = (job.result?.channels?.[0]?.words ?? []).map((w) => ({ w: w.punctuated_word ?? w.word, c: w.confidence, start: w.start ?? 0, end: w.end ?? w.start ?? 0, s: w.speaker ?? 0 }));
        const seconds = words.length ? words[words.length - 1].end : 0;
        calls[0].cost = (seconds / 3600) * PRICES.transcriptionPerHour;
        calls[0].note = `${seconds.toFixed(0)} seconds of audio.`;
        return { words, calls };
      }
      if (job?.status === "failed") {
        calls.push(poll[0]);
        throw new SullyError({ title: "Transcription failed", message: job.error?.message ?? job.result?.error ?? "Sully could not transcribe this recording." }, calls);
      }
      if (Date.now() > deadline) throw new SullyError({ title: "Still transcribing", message: "Sully is still working on this recording, and the app stopped waiting. Try a shorter recording." }, calls);
    }
  } finally {
    // Whatever happened, the job is deleted at Sully. A failed delete does not lose the words. The tracker still has the job, so the page says it.
    const { call, gone } = await deleteJob(id);
    calls.push(call);
    if (gone) await jobs?.deleted(id).catch(() => undefined);
  }
}

/** Asks Sully once to delete a job. `gone` is true when Sully says so, or when Sully does not know the job (any more). */
export async function deleteJob(id: string): Promise<{ call: ApiCall; gone: boolean }> {
  const path = `${TRANSCRIPTIONS_PATH}/${id}`;
  const calls: ApiCall[] = [];
  await send(baseCall("DELETE", path, "Delete the job at Sully", undefined, curl("DELETE", path)), { method: "DELETE", headers: auth(requireKeys("Deleting the job")) }, calls).catch((err) => {
    if (!(err instanceof SullyError) || !calls.length) throw err;
  });
  const call = calls[calls.length - 1];
  return { call, gone: call.ok || call.status === 404 };
}

// ---------- M1 ----------

export type M1Request = {
  model: "sully-m1";
  reasoning_effort: "none";
  temperature: number;
  max_completion_tokens: number;
  response_format: { type: "json_object" };
  messages: { role: "system" | "user"; content: string }[];
};

export function m1Request(system: string, user: string): M1Request {
  return {
    model: "sully-m1",
    reasoning_effort: "none",
    temperature: 0,
    max_completion_tokens: 1200,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
  };
}

/** One M1 request. Returns the reply text and the recorded call. */
export async function askM1(body: M1Request, label: string): Promise<{ text: string; call: ApiCall }> {
  const config = requireKeys("Sully M1");
  const calls: ApiCall[] = [];
  const res = await send<{ choices?: { message?: { content?: string | null }; finish_reason?: string }[]; usage?: { prompt_tokens?: number; completion_tokens?: number; prompt_tokens_details?: { cached_tokens?: number } } }>(
    baseCall("POST", M1_PATH, label, JSON.stringify(body, null, 2), m1Curl(body)),
    { method: "POST", headers: { ...auth(config), "Content-Type": "application/json" }, body: JSON.stringify(body) },
    calls,
  );
  const u = res.usage;
  if (u) {
    const cached = u.prompt_tokens_details?.cached_tokens ?? 0;
    calls[0].cost = ((u.prompt_tokens ?? 0) - cached) * PRICES.m1In + cached * PRICES.m1CachedIn + (u.completion_tokens ?? 0) * PRICES.m1Out;
    calls[0].note = `${u.prompt_tokens ?? 0} tokens in, ${u.completion_tokens ?? 0} out.`;
  }
  return { text: res.choices?.[0]?.message?.content ?? "", call: calls[0] };
}

/** The panel entry for a saved reply: the request is built but not sent. */
export function savedM1Call(body: M1Request, label: string, reply: string): ApiCall {
  return { ...baseCall("POST", M1_PATH, label, JSON.stringify(body, null, 2), m1Curl(body)), demo: true, status: 200, ok: true, cost: 0, responsePreview: cut(reply), note: "Saved reply from an earlier live run. This request was not sent." };
}

export function savedTranscriptionCall(name: string, words: Word[]): ApiCall {
  return {
    ...baseCall("POST", TRANSCRIPTIONS_PATH, `Transcribe ${name}`, `multipart/form-data: audio=@${name}, language=en, dictation=false`, curl("POST", TRANSCRIPTIONS_PATH, uploadForm(name, "audio/mpeg"))),
    demo: true,
    status: 200,
    ok: true,
    cost: 0,
    responsePreview: cut(JSON.stringify({ words: words.slice(0, 5), more: Math.max(0, words.length - 5) }, null, 2)),
    note: "Saved result from an earlier live run. This request was not sent.",
  };
}

// ---------- Plumbing ----------

async function send<T>(call: ApiCall, init: RequestInit, calls: ApiCall[]): Promise<T> {
  const started = Date.now();
  let res: Response;
  let text: string;
  try {
    res = await fetch(`${getSullyConfig().baseUrl}${call.path}`, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
    text = await res.text();
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    calls.push({ ...call, latencyMs: Date.now() - started, error: message });
    throw new SullyError(describeSullyError({ status: null, message }), calls);
  }
  let parsed: unknown;
  try {
    parsed = text ? JSON.parse(text) : {};
  } catch {
    parsed = undefined;
  }
  const requestId = res.headers.get("x-request-id") ?? undefined;
  const done: ApiCall = { ...call, status: res.status, ok: res.ok, latencyMs: Date.now() - started, requestId, responsePreview: text ? cut(parsed ? JSON.stringify(parsed, null, 2) : text) : undefined };
  if (!res.ok) {
    const e = (parsed as { error?: { code?: string; message?: string } | string } | undefined)?.error;
    const message = typeof e === "string" ? e : e?.message;
    calls.push({ ...done, error: message ?? `HTTP ${res.status}` });
    throw new SullyError(describeSullyError({ status: res.status, code: typeof e === "object" ? e?.code : undefined, message, requestId }), calls);
  }
  if (parsed === undefined) {
    calls.push({ ...done, ok: false, error: "The response is not JSON." });
    throw new SullyError({ title: "Unexpected response", message: "Sully returned a response that is not JSON.", status: res.status, requestId }, calls);
  }
  calls.push(done);
  return parsed as T;
}

function requireKeys(what: string) {
  const config = getSullyConfig();
  if (config.demo || !config.accountId) {
    throw new SullyError({ title: "Needs your Sully keys", message: `${what} needs SULLY_ACCOUNT_ID and SULLY_API_KEY in .env.local. In demo mode, use the sample calls.` }, []);
  }
  return config;
}

function auth(config: { accountId: string; apiKey: string }): Record<string, string> {
  return { "X-Account-Id": config.accountId, "X-Api-Key": config.apiKey };
}

function baseCall(method: string, path: string, label: string, requestBody: string | undefined, curlText: string): ApiCall {
  return {
    id: randomUUID(),
    label,
    method,
    path,
    requestHeaders: { "X-Account-Id": "[your account id]", "X-Api-Key": "[redacted]" },
    requestBody: requestBody ? cut(requestBody) : undefined,
    curl: curlText,
    demo: false,
    status: null,
    ok: false,
    latencyMs: 0,
    at: new Date().toISOString(),
  };
}

/** A curl command a developer can paste into a terminal (environment variables, never the real key). */
function curl(method: string, path: string, extra: string[] = []): string {
  return [`curl --request ${method} "$SULLY_API_BASE_URL${path}"`, `  --header "X-Account-Id: $SULLY_ACCOUNT_ID"`, `  --header "X-Api-Key: $SULLY_API_KEY"`, ...extra.map((x) => `  ${x}`)].join(" \\\n");
}
function m1Curl(body: M1Request): string {
  return `${curl("POST", M1_PATH, [`--header "Content-Type: application/json"`, `--data @- <<'JSON'`])}\n${JSON.stringify(body, null, 2)}\nJSON`;
}

const cut = (s: string) => (s.length > PREVIEW ? `${s.slice(0, PREVIEW)}\n... (${s.length - PREVIEW} more characters)` : s);
