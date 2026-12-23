/**
 * Tiny JSON file store under app/data/ (gitignored). No database to install.
 *
 *   data/accounts.json      the logins (hashed passwords)
 *   data/checklists.json    the checklists, as edited in the app
 *   data/calls/<id>.json    one file per call (words, lines, review, log, API calls)
 *   data/audio/<id>.<ext>   the recording, until someone deletes it
 *
 * Every read-modify-write, and every check that decides if it is allowed, runs inside one lock.
 */
import { randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { CHECKLISTS_FILE, DATA_DIR } from "./config";
import { Refusal } from "./http";
import { hashPassword } from "./password";
import type { CallRecord, Checklist, Role, StoredAccount, User } from "./types";

const CALLS_DIR = path.join(DATA_DIR, "calls");
const AUDIO_DIR = path.join(DATA_DIR, "audio");
const ACCOUNTS_FILE = path.join(DATA_DIR, "accounts.json");
const LISTS_FILE = path.join(DATA_DIR, "checklists.json");
const SAFE_ID = /^[a-zA-Z0-9-]+$/;
const SAFE_FILE = /^[a-zA-Z0-9-]+\.[a-z0-9]+$/;

// One lock shared by every route in this Node process.
const holder = globalThis as unknown as { __callQaLock?: Promise<unknown> };
function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const next = (holder.__callQaLock ?? Promise.resolve()).then(fn, fn);
  holder.__callQaLock = next.catch(() => undefined);
  return next;
}

async function readJson<T>(file: string): Promise<T | undefined> {
  try {
    return JSON.parse(await fs.readFile(file, "utf8")) as T;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw err;
  }
}

async function writeJson(file: string, value: unknown): Promise<void> {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${randomUUID()}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(value, null, 1));
  await fs.rename(tmp, file);
}

const notFound = (what: string) => new Refusal(404, { title: "Not found", message: `This ${what} does not exist.` });

// ---------- Accounts ----------

const DEFAULT_PASSWORD = "change-me";

/** First run: one admin (from ADMIN_EMAIL and ADMIN_PASSWORD), one supervisor and two front-desk staff. */
function seedAccounts(): StoredAccount[] {
  const createdAt = new Date().toISOString();
  const env = (k: string) => (process.env[k] ?? "").trim();
  if (!env("ADMIN_EMAIL") || !env("ADMIN_PASSWORD")) console.warn("[auth] ADMIN_EMAIL or ADMIN_PASSWORD is not set. The admin is admin@example.com with the default password. Change it.");
  const make = (role: Role, name: string, email: string, password = DEFAULT_PASSWORD): StoredAccount => ({ id: randomUUID(), role, email, name, createdAt, passwordHash: hashPassword(password) });
  return [
    make("admin", "Admin", env("ADMIN_EMAIL").toLowerCase() || "admin@example.com", env("ADMIN_PASSWORD") || DEFAULT_PASSWORD),
    make("supervisor", "Dana Whitfield", "supervisor@example.com"),
    make("staff", "Maya Lopez", "maya@example.com"),
    make("staff", "Owen Clark", "owen@example.com"),
  ];
}

async function accountsInLock(): Promise<StoredAccount[]> {
  const existing = await readJson<StoredAccount[]>(ACCOUNTS_FILE);
  if (existing) return existing;
  const seeded = seedAccounts();
  await writeJson(ACCOUNTS_FILE, seeded);
  return seeded;
}
const readAccounts = async () => (await readJson<StoredAccount[]>(ACCOUNTS_FILE)) ?? withLock(accountsInLock);

function toUser({ passwordHash: _hash, ...user }: StoredAccount): User {
  void _hash;
  return user;
}

export async function findAccountByEmail(email: string): Promise<StoredAccount | undefined> {
  const e = email.trim().toLowerCase();
  return (await readAccounts()).find((a) => a.email === e);
}
export async function getUser(id: string): Promise<User | undefined> {
  const a = (await readAccounts()).find((x) => x.id === id);
  return a && toUser(a);
}
export async function listUsers(role?: Role): Promise<User[]> {
  return (await readAccounts()).filter((a) => !role || a.role === role).map(toUser);
}

const EMAIL_TAKEN = () => new Refusal(409, { title: "Check the form", message: "An account with that email already exists." });

export function createUser(input: { name: string; email: string; role: Role }, password: string): Promise<User> {
  return withLock(async () => {
    const accounts = await accountsInLock();
    if (accounts.some((a) => a.email === input.email)) throw EMAIL_TAKEN();
    const account: StoredAccount = { ...input, id: randomUUID(), createdAt: new Date().toISOString(), passwordHash: hashPassword(password) };
    await writeJson(ACCOUNTS_FILE, [...accounts, account]);
    return toUser(account);
  });
}
/** Sets a new password. Works for every account. */
export function setPassword(id: string, password: string): Promise<User> {
  return withLock(async () => {
    const accounts = await accountsInLock();
    const a = accounts.find((x) => x.id === id);
    if (!a) throw notFound("account");
    a.passwordHash = hashPassword(password);
    await writeJson(ACCOUNTS_FILE, accounts);
    return toUser(a);
  });
}
/** Removes a login. The calls stay. The admin account cannot be removed. */
export function deleteUser(id: string): Promise<void> {
  return withLock(async () => {
    const accounts = await accountsInLock();
    const a = accounts.find((x) => x.id === id);
    if (!a) throw notFound("account");
    if (a.role === "admin") throw new Refusal(409, { title: "Not allowed", message: "The admin account cannot be removed." });
    await writeJson(
      ACCOUNTS_FILE,
      accounts.filter((x) => x.id !== id),
    );
  });
}

// ---------- Checklists ----------

async function listsInLock(): Promise<Checklist[]> {
  const existing = await readJson<Checklist[]>(LISTS_FILE);
  if (existing) return existing;
  const seeded = ((await readJson<Omit<Checklist, "rev">[]>(CHECKLISTS_FILE)) ?? []).map((c) => ({ ...c, rev: 1 }));
  await writeJson(LISTS_FILE, seeded);
  return seeded;
}
export const listChecklists = async () => (await readJson<Checklist[]>(LISTS_FILE)) ?? withLock(listsInLock);
export const getChecklist = async (id: string) => (await listChecklists()).find((c) => c.id === id);

export function createChecklist(name: string, by: string): Promise<Checklist> {
  return withLock(async () => {
    const lists = await listsInLock();
    const list: Checklist = { id: `list-${randomUUID().slice(0, 8)}`, name, rev: 1, updatedAt: new Date().toISOString(), updatedBy: by, items: [{ id: `item-${randomUUID().slice(0, 8)}`, question: "Write a question about the call", met: ["Write one thing that must happen on the call"], na: "" }] };
    await writeJson(LISTS_FILE, [...lists, list]);
    return list;
  });
}
/** Saves a checklist only when nobody saved it since this copy was opened. */
export function saveChecklist(id: string, rev: number, change: Pick<Checklist, "name" | "items">, by: string): Promise<Checklist> {
  return withLock(async () => {
    const lists = await listsInLock();
    const list = lists.find((c) => c.id === id);
    if (!list) throw notFound("checklist");
    if (list.rev !== rev) throw new Refusal(409, { title: "Someone else saved this checklist", message: `${list.updatedBy ?? "Another person"} saved it after you opened it. Your text is still here. Copy what you need, then load the newest version.` });
    Object.assign(list, change, { rev: rev + 1, updatedAt: new Date().toISOString(), updatedBy: by });
    await writeJson(LISTS_FILE, lists);
    return list;
  });
}
export function deleteChecklist(id: string): Promise<void> {
  return withLock(async () => {
    const lists = await listsInLock();
    if (!lists.some((c) => c.id === id)) throw notFound("checklist");
    if (lists.length === 1) throw new Refusal(409, { title: "Not deleted", message: "The app needs at least one checklist." });
    await writeJson(
      LISTS_FILE,
      lists.filter((c) => c.id !== id),
    );
  });
}

// ---------- Calls ----------

const callFile = (id: string) => path.join(CALLS_DIR, `${id}.json`);

export async function listCalls(): Promise<CallRecord[]> {
  const files = await fs.readdir(CALLS_DIR).catch(() => [] as string[]);
  const calls = await Promise.all(files.filter((f) => f.endsWith(".json")).map((f) => readJson<CallRecord>(path.join(CALLS_DIR, f))));
  return calls.filter((c): c is CallRecord => Boolean(c));
}
export async function getCall(id: string): Promise<CallRecord | undefined> {
  return SAFE_ID.test(id) ? readJson<CallRecord>(callFile(id)) : undefined;
}
export function addCall(call: CallRecord, audio?: Buffer): Promise<void> {
  return withLock(async () => {
    if (audio && call.audio) {
      await fs.mkdir(AUDIO_DIR, { recursive: true });
      await fs.writeFile(path.join(AUDIO_DIR, call.audio.file), audio);
    }
    await writeJson(callFile(call.id), call);
  });
}
/** Read, check and write under the lock. `change` throws a Refusal when it is not allowed, and then nothing is written. */
export function updateCall(id: string, change: (call: CallRecord) => void): Promise<CallRecord> {
  return withLock(async () => {
    const call = SAFE_ID.test(id) ? await readJson<CallRecord>(callFile(id)) : undefined;
    if (!call) throw notFound("call");
    change(call);
    call.updatedAt = new Date().toISOString();
    call.version += 1;
    await writeJson(callFile(id), call);
    return call;
  });
}
export function deleteCall(id: string): Promise<void> {
  return withLock(async () => {
    const call = SAFE_ID.test(id) ? await readJson<CallRecord>(callFile(id)) : undefined;
    if (!call) throw notFound("call");
    if (call.audio) await removeAudio(call.audio.file);
    await fs.rm(callFile(id), { force: true });
  });
}
/** Deletes the recording and keeps the words. */
export function deleteAudio(id: string, by: string): Promise<CallRecord> {
  return withLock(async () => {
    const call = SAFE_ID.test(id) ? await readJson<CallRecord>(callFile(id)) : undefined;
    if (!call) throw notFound("call");
    if (!call.audio) throw new Refusal(409, { title: "No recording", message: "There is no kept recording to delete." });
    if (!call.words.length) throw new Refusal(409, { title: "Not deleted", message: "This recording has no transcript yet. Delete the whole call instead." });
    await removeAudio(call.audio.file);
    delete call.audio;
    call.version += 1;
    call.updatedAt = new Date().toISOString();
    call.log.push({ at: call.updatedAt, by, what: "Deleted the recording" });
    await writeJson(callFile(id), call);
    return call;
  });
}
async function removeAudio(file: string) {
  if (SAFE_FILE.test(file)) await fs.rm(path.join(AUDIO_DIR, file), { force: true });
}
export async function readAudio(file: string): Promise<Buffer | undefined> {
  return SAFE_FILE.test(file) ? fs.readFile(path.join(AUDIO_DIR, file)).catch(() => undefined) : undefined;
}
