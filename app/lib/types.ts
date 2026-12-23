// Shared types used by the server and the browser.

/** admin: accounts, sees everything, changes no review. supervisor: uploads and reviews calls. staff: front-desk staff, sees their own confirmed reviews. */
export type Role = "admin" | "supervisor" | "staff";

/** A logged-in account as the app sees it (never includes the password hash). */
export type User = { id: string; role: Role; email: string; name: string; createdAt: string };

/** What is saved in data/accounts.json. */
export type StoredAccount = User & { passwordHash: string };

/** A friendly error that is safe to show in the UI. */
export type AppError = { title: string; message: string; status?: number | null; code?: string; requestId?: string };

/** One request made to Sully, recorded for the API calls panel. */
export type ApiCall = {
  id: string;
  label: string;
  method: string;
  path: string;
  requestHeaders: Record<string, string>;
  requestBody?: string; // truncated for display
  status: number | null;
  ok: boolean;
  latencyMs: number;
  requestId?: string;
  responsePreview?: string;
  error?: string;
  curl: string;
  demo: boolean;
  note?: string;
  /** What this call cost in US dollars, from the Sully price list. */
  cost?: number;
  at: string;
};

// ---------- Checklists ----------

/** One checklist item. `met` holds one thing per entry; all of them are needed for "met". An empty `na` means the item always applies. */
export type ChecklistItem = { id: string; question: string; met: string[]; na: string };
export type Checklist = { id: string; name: string; items: ChecklistItem[]; rev: number; updatedAt?: string; updatedBy?: string };

// ---------- The transcript ----------

/** One word as Sully Transcription returned it: c = confidence 0 to 1, s = voice number. Words are never edited. */
export type Word = { w: string; c?: number; start: number; end: number; s: number };

export type Who = "desk" | "caller" | "other";

/** One numbered line: a run of words by one voice. from and to index into the words (to is not included). */
export type Line = {
  n: number;
  from: number;
  to: number;
  voice: number;
  who: Who;
  /** Why a person should check who speaks here. */
  unclear?: string;
  /** Set when a person fixed who speaks. */
  fixedBy?: string;
};

// ---------- The review ----------

export type Status = "met" | "partly" | "not_met" | "na";

/** What M1 suggested for one item, after code checked every line number. Line numbers only: the words always come from the transcript. */
export type Suggestion = {
  status: Status;
  /** One entry per thing in the item's `met` list. */
  parts: { found: boolean; lines: number[] }[];
  /** The lines that show it (met, partly met, does not apply). */
  lines: number[];
  /** For "not met" and "partly met": the closest lines, for the person to check. */
  nearby: number[];
  /** M1's one short reason. Not checked, and shown as such. Never kept for "not met". */
  reason?: string;
  at: string;
};

export type Decision = { status: Status; note: string; by: string; at: string; /** The person kept M1's suggestion. */ agreed: boolean; /** What M1 had suggested, if anything. */ suggested?: Status };

export type ItemReview = {
  itemId: string;
  suggestion?: Suggestion;
  /** Why there is no suggestion: the item is "Needs a person". */
  noSuggestion?: string;
  decision?: Decision;
  /** Kept when a confirmed item goes back to "to confirm". */
  keptNote?: string;
  /** Goes up with every change; a save with an old number is refused. */
  rev: number;
};

/** What M1 pointed at for "Tell someone now". */
export type UrgentFinding = { urgent: boolean; handOff: boolean; lines: number[]; handOffLines: number[]; reason?: string; at: string };

export type UrgentAnswer = "told" | "handed_off" | "not_urgent";
export type UrgentReview = {
  finding?: UrgentFinding;
  /** Why there is no finding: a person must listen to the call. */
  noFinding?: string;
  decision?: { answer: UrgentAnswer; note: string; by: string; at: string };
  keptNote?: string;
  rev: number;
};

export type CallState = "transcribing" | "checking" | "speakers" | "ready" | "failed";

export type CallRecord = {
  id: string;
  createdAt: string;
  updatedAt: string;
  /** Goes up with every save, so the browser never puts an older copy over a newer one. */
  version: number;
  demo: boolean;
  title: string;
  createdBy: { id: string; name: string };
  /** The front-desk staff member on the call. Only they see the confirmed review. */
  staff?: { id: string; name: string };
  source: "sample" | "upload";
  sourceName: string;
  sample?: string;
  /** Use the saved replies of a sample, so nothing is sent to Sully. */
  replay: boolean;
  /** Who said that the people on the call were told about the recording. Not needed for the made-up samples. */
  consent?: { by: string; at: string };
  audio?: { file: string; mime: string; bytes: number };
  /** A copy of the checklist as it was when the call was added. */
  checklist: Pick<Checklist, "id" | "name" | "items" | "rev">;
  state: CallState;
  /** The run in progress. A result from an older run is thrown away. */
  run?: { id: string; startedAt: string };
  error?: AppError;
  /** Transcription jobs that Sully has not confirmed as deleted. While one is here, Sully may still have the recording. */
  jobsAtSully?: string[];
  words: Word[];
  lines: Line[];
  /** Who said who is who: M1 with the voices, or a person. Empty until it is known. */
  whoBy?: string;
  items: ItemReview[];
  urgent: UrgentReview;
  finished?: { by: string; at: string };
  replies: { by: string; byId: string; at: string; text: string }[];
  log: { at: string; by: string; what: string }[];
  calls: ApiCall[];
};
