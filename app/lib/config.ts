import path from "node:path";

/** Local JSON store for accounts, checklists, calls and recordings (gitignored). */
export const DATA_DIR = path.join(process.cwd(), "data");
/** The made-up calls shipped with the kit (script, answer key, audio, saved replies). */
export const TEST_DATA_DIR = path.join(process.cwd(), "test-data");
/** The three checklists the app starts with. */
export const CHECKLISTS_FILE = path.join(process.cwd(), "config", "checklists.json");
/** The letterhead on the printed review. */
export const CLINIC_FILE = path.join(process.cwd(), "config", "clinic.json");

/** Upload size limit (Sully Transcription accepts up to 100 MiB). */
export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
/** How long a run waits for Transcription to finish. */
export const TRANSCRIBE_WAIT_MS = 240_000;
/** A run that is older than this has stopped (for example, the server was restarted). */
export const RUN_TIMEOUT_MS = 6 * 60_000;

/** Sully prices in US dollars, from docs-sully/pricing.md. */
export const PRICES = { transcriptionPerHour: 0.3, m1In: 1.5 / 1e6, m1CachedIn: 0.3 / 1e6, m1Out: 4.6 / 1e6 };

export type SullyConfig = { accountId: string; apiKey: string; baseUrl: string; demo: boolean };

/** Reads Sully settings from .env.local. Without an API key the app runs in demo mode. */
export function getSullyConfig(): SullyConfig {
  const apiKey = (process.env.SULLY_API_KEY ?? "").trim();
  const accountId = (process.env.SULLY_ACCOUNT_ID ?? "").trim();
  const baseUrl = ((process.env.SULLY_API_BASE_URL ?? "").trim() || "https://api.sully.ai").replace(/\/+$/, "");
  return { accountId, apiKey, baseUrl, demo: apiKey === "" };
}

export function isDemoMode(): boolean {
  return getSullyConfig().demo;
}
