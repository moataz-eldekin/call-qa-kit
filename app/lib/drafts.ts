"use client";

/**
 * Typed text that is not saved yet. It is kept in the browser tab (sessionStorage), so a failed save, a timeout or a reload
 * never loses it. It is removed only after the server confirms the save.
 */
import { useCallback, useSyncExternalStore } from "react";

const memory = new Map<string, string>();
const listeners = new Set<() => void>();
const PREFIX = "callqa:";

function read(key: string): string | null {
  if (memory.has(key)) return memory.get(key)!;
  try {
    return sessionStorage.getItem(PREFIX + key);
  } catch {
    return null; // storage is blocked: the text lives as long as the page
  }
}
function write(key: string, value: string | null) {
  if (value === null) memory.delete(key);
  else memory.set(key, value);
  try {
    if (value === null) sessionStorage.removeItem(PREFIX + key);
    else sessionStorage.setItem(PREFIX + key, value);
  } catch {
    // storage is blocked or full: the memory copy is used
  }
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

/** The draft for a key (or the saved text when there is none), a setter, and "forget" for after a save. */
export function useDraft(key: string, saved = ""): [string, (v: string) => void, (sent?: string) => void] {
  const draft = useSyncExternalStore(
    subscribe,
    () => read(key),
    () => null,
  );
  const set = useCallback((v: string) => write(key, v), [key]);
  // Text typed while the save was on its way is not in `sent`, so it stays.
  const forget = useCallback(
    (sent?: string) => {
      if (sent === undefined || read(key) === sent || read(key) === null) write(key, null);
    },
    [key],
  );
  return [draft ?? saved, set, forget];
}
