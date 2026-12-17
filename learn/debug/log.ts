// In-app log of the learning layer, readable on the hidden debug screen
// without Xcode. Entries also go to Streamyfin's own log (Settings → Logs).
import { useSyncExternalStore } from "react";
import { writeToLog } from "@/utils/log";
import { storage } from "@/utils/mmkv";

export type LearnLogLevel = "debug" | "info" | "warn" | "error";
export type LearnLogEntry = {
  t: number;
  level: LearnLogLevel;
  msg: string;
  data?: string;
};

const MAX = 400;
const PERSIST_KEY = "learn.log.v1";
const listeners = new Set<() => void>();
let entries: LearnLogEntry[] = (() => {
  try {
    return JSON.parse(storage.getString(PERSIST_KEY) ?? "[]");
  } catch {
    return [];
  }
})();
let persistTimer: ReturnType<typeof setTimeout> | null = null;

const stringify = (data: unknown): string | undefined => {
  if (data === undefined) return undefined;
  if (data instanceof Error) return `${data.name}: ${data.message}`;
  if (typeof data === "string") return data;
  try {
    return JSON.stringify(data).slice(0, 1500);
  } catch {
    return String(data);
  }
};

export const learnLog = (level: LearnLogLevel, msg: string, data?: unknown) => {
  const entry: LearnLogEntry = {
    t: Date.now(),
    level,
    msg,
    data: stringify(data),
  };
  entries = [...entries.slice(-(MAX - 1)), entry];
  for (const l of listeners) l();
  // Persisted in batches: a crash keeps what led to it, playback is not slowed.
  if (!persistTimer) {
    persistTimer = setTimeout(() => {
      persistTimer = null;
      storage.set(PERSIST_KEY, JSON.stringify(entries.slice(-150)));
    }, 2000);
  }
  if (level !== "debug") {
    writeToLog(
      level === "warn" ? "WARN" : level === "error" ? "ERROR" : "INFO",
      `[learn] ${msg}`,
      entry.data,
    );
  }
};

export const clearLearnLog = () => {
  entries = [];
  storage.set(PERSIST_KEY, "[]");
  for (const l of listeners) l();
};

export const learnLogAsText = (): string =>
  entries
    .map(
      (e) =>
        `${new Date(e.t).toISOString().slice(11, 23)} ${e.level.toUpperCase()} ${e.msg}${e.data ? ` | ${e.data}` : ""}`,
    )
    .join("\n");

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const snapshot = () => entries;

export const useLearnLog = () => useSyncExternalStore(subscribe, snapshot);

/** Live values the debug screen shows (current cue, clock drift...). */
const live = new Map<string, string>();
const liveListeners = new Set<() => void>();
let liveSnapshot: Record<string, string> = {};
export const setLearnLive = (key: string, value: string) => {
  if (live.get(key) === value) return;
  live.set(key, value);
  liveSnapshot = Object.fromEntries(live);
  for (const l of liveListeners) l();
};
export const useLearnLive = () =>
  useSyncExternalStore(
    (l) => {
      liveListeners.add(l);
      return () => liveListeners.delete(l);
    },
    () => liveSnapshot,
  );
