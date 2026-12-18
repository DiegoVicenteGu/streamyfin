// Explanations already fetched (so asking twice costs nothing) and the ones
// waiting for a connection. Same SQLite file as the saved words.
import { useSyncExternalStore } from "react";
import { getDb, notifySavedWordsChanged } from "../words/store";
import { type ExplainInput, type Explanation, explanationKey } from "./prompt";

let version = 0;
const listeners = new Set<() => void>();
const bump = () => {
  version++;
  for (const l of listeners) l();
};
/** Changes whenever an explanation arrives or the queue changes. */
export const useExplainVersion = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => version,
  );

export const getCachedExplanation = async (
  key: string,
): Promise<Explanation | null> => {
  const db = await getDb();
  const row = await db.getFirstAsync<{ json: string }>(
    "SELECT json FROM explanations WHERE key = ?",
    [key],
  );
  return row ? (JSON.parse(row.json) as Explanation) : null;
};

export const putExplanation = async (
  input: ExplainInput,
  explanation: Explanation,
  model: string,
) => {
  const db = await getDb();
  const key = explanationKey(input.text, input.sentence);
  const json = JSON.stringify(explanation);
  await db.runAsync(
    "INSERT OR REPLACE INTO explanations (key, json, model, created_at) VALUES (?, ?, ?, ?)",
    [key, json, model, Date.now()],
  );
  await db.runAsync("DELETE FROM explain_queue WHERE key = ?", [key]);
  const res = await db.runAsync(
    "UPDATE saved_words SET explanation = ? WHERE text = ? COLLATE NOCASE AND sentence = ?",
    [json, input.text, input.sentence],
  );
  if (res.changes > 0) notifySavedWordsChanged();
  bump();
};

export const enqueue = async (input: ExplainInput) => {
  const db = await getDb();
  await db.runAsync(
    "INSERT OR IGNORE INTO explain_queue (key, input, created_at) VALUES (?, ?, ?)",
    [
      explanationKey(input.text, input.sentence),
      JSON.stringify(input),
      Date.now(),
    ],
  );
  bump();
};

export const isQueued = async (key: string) => {
  const db = await getDb();
  const row = await db.getFirstAsync<{ key: string }>(
    "SELECT key FROM explain_queue WHERE key = ?",
    [key],
  );
  return row !== null;
};

export type QueuedRequest = {
  key: string;
  input: ExplainInput;
  attempts: number;
};

export const listQueue = async (): Promise<QueuedRequest[]> => {
  const db = await getDb();
  const rows = await db.getAllAsync<{
    key: string;
    input: string;
    attempts: number;
  }>("SELECT key, input, attempts FROM explain_queue ORDER BY created_at");
  return rows.map((r) => ({
    key: r.key,
    input: JSON.parse(r.input),
    attempts: r.attempts,
  }));
};

export const markQueueFailure = async (key: string, error: string) => {
  const db = await getDb();
  await db.runAsync(
    "UPDATE explain_queue SET attempts = attempts + 1, last_error = ? WHERE key = ?",
    [error, key],
  );
};

export const dropFromQueue = async (key: string) => {
  const db = await getDb();
  await db.runAsync("DELETE FROM explain_queue WHERE key = ?", [key]);
  bump();
};

export const queueCount = async () => {
  const db = await getDb();
  const row = await db.getFirstAsync<{ n: number }>(
    "SELECT COUNT(*) AS n FROM explain_queue",
  );
  return row?.n ?? 0;
};
