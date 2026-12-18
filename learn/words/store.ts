// Saved words and phrases, with the context they were met in. Local SQLite
// (Documents/SQLite/lingoflix.db). Detailed explanations land in
// `explanation`; phase 5's review list and Anki export read them.
import type { SQLiteDatabase } from "expo-sqlite";
import { useSyncExternalStore } from "react";
import { explanationKey } from "../ai/prompt";
import { learnLog } from "../debug/log";
import { NEW_PER_SESSION, type ReviewState } from "../review/schedule";

export type SavedWord = {
  id: number;
  text: string;
  /** Dictionary headword it resolved to ("run" for "running"), if any. */
  lemma: string | null;
  /** Short Spanish meaning shown in lists and on the card back. */
  meaning: string | null;
  ipa: string | null;
  sentence: string;
  sentenceTranslation: string | null;
  itemId: string | null;
  title: string | null;
  /** Seconds into the item where the line starts. */
  position: number | null;
  createdAt: number;
  /** Detailed explanation from Claude, JSON (`Explanation`), once fetched. */
  explanation: string | null;
  syncedAt: number | null;
} & ReviewState;

// Review columns added in phase 5; ALTER TABLE has no IF NOT EXISTS.
const REVIEW_COLUMNS: [string, string][] = [
  ["due_at", "INTEGER"],
  ["interval_days", "REAL NOT NULL DEFAULT 0"],
  ["ease", "REAL NOT NULL DEFAULT 2.5"],
  ["reps", "INTEGER NOT NULL DEFAULT 0"],
  ["lapses", "INTEGER NOT NULL DEFAULT 0"],
];

const DB_NAME = "lingoflix.db";

let dbPromise: Promise<SQLiteDatabase> | null = null;
/** Shared with the explanation cache and queue in `../ai/store`. */
export const getDb = () => {
  if (!dbPromise) {
    dbPromise = (async () => {
      const SQLite = await import("expo-sqlite");
      const db = await SQLite.openDatabaseAsync(DB_NAME);
      await db.execAsync(`
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS saved_words (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          text TEXT NOT NULL,
          lemma TEXT,
          meaning TEXT,
          ipa TEXT,
          sentence TEXT NOT NULL,
          sentence_translation TEXT,
          item_id TEXT,
          title TEXT,
          position REAL,
          created_at INTEGER NOT NULL,
          explanation TEXT,
          synced_at INTEGER
        );
        CREATE INDEX IF NOT EXISTS saved_words_text ON saved_words (text COLLATE NOCASE);
        CREATE TABLE IF NOT EXISTS explanations (
          key TEXT PRIMARY KEY,
          json TEXT NOT NULL,
          model TEXT,
          created_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS explain_queue (
          key TEXT PRIMARY KEY,
          input TEXT NOT NULL,
          created_at INTEGER NOT NULL,
          attempts INTEGER NOT NULL DEFAULT 0,
          last_error TEXT
        );
      `);
      const columns = await db.getAllAsync<{ name: string }>(
        "PRAGMA table_info(saved_words)",
      );
      const have = new Set(columns.map((c) => c.name));
      for (const [name, type] of REVIEW_COLUMNS) {
        if (!have.has(name)) {
          await db.execAsync(
            `ALTER TABLE saved_words ADD COLUMN ${name} ${type}`,
          );
        }
      }
      return db;
    })().catch((e) => {
      dbPromise = null;
      throw e;
    });
  }
  return dbPromise;
};

// A version counter lets screens re-read after a change.
let version = 0;
const listeners = new Set<() => void>();
const bump = () => {
  version++;
  for (const l of listeners) l();
};
export const notifySavedWordsChanged = bump;
export const useSavedWordsVersion = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => version,
  );

type Row = {
  id: number;
  text: string;
  lemma: string | null;
  meaning: string | null;
  ipa: string | null;
  sentence: string;
  sentence_translation: string | null;
  item_id: string | null;
  title: string | null;
  position: number | null;
  created_at: number;
  explanation: string | null;
  synced_at: number | null;
  due_at: number | null;
  interval_days: number;
  ease: number;
  reps: number;
  lapses: number;
};

const fromRow = (r: Row): SavedWord => ({
  id: r.id,
  text: r.text,
  lemma: r.lemma,
  meaning: r.meaning,
  ipa: r.ipa,
  sentence: r.sentence,
  sentenceTranslation: r.sentence_translation,
  itemId: r.item_id,
  title: r.title,
  position: r.position,
  createdAt: r.created_at,
  explanation: r.explanation,
  syncedAt: r.synced_at,
  dueAt: r.due_at,
  intervalDays: r.interval_days,
  ease: r.ease,
  reps: r.reps,
  lapses: r.lapses,
});

export type NewSavedWord = Omit<
  SavedWord,
  "id" | "createdAt" | "explanation" | "syncedAt" | keyof ReviewState
>;

export const saveWord = async (w: NewSavedWord): Promise<number> => {
  const db = await getDb();
  // The same word from the same line is one card, not two.
  const existing = await db.getFirstAsync<{ id: number }>(
    "SELECT id FROM saved_words WHERE text = ? COLLATE NOCASE AND sentence = ?",
    [w.text, w.sentence],
  );
  if (existing) return existing.id;
  const res = await db.runAsync(
    `INSERT INTO saved_words
      (text, lemma, meaning, ipa, sentence, sentence_translation, item_id, title, position, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      w.text,
      w.lemma,
      w.meaning,
      w.ipa,
      w.sentence,
      w.sentenceTranslation,
      w.itemId,
      w.title,
      w.position,
      Date.now(),
    ],
  );
  // An explanation fetched before saving goes with the word.
  await db.runAsync(
    "UPDATE saved_words SET explanation = (SELECT json FROM explanations WHERE key = ?) WHERE id = ?",
    [explanationKey(w.text, w.sentence), res.lastInsertRowId],
  );
  learnLog("info", "Palabra guardada", { text: w.text, title: w.title });
  bump();
  return res.lastInsertRowId;
};

export const deleteWord = async (id: number) => {
  const db = await getDb();
  await db.runAsync("DELETE FROM saved_words WHERE id = ?", [id]);
  bump();
};

export const isSaved = async (text: string, sentence: string) => {
  const db = await getDb();
  const row = await db.getFirstAsync<{ id: number }>(
    "SELECT id FROM saved_words WHERE text = ? COLLATE NOCASE AND sentence = ?",
    [text, sentence],
  );
  return row?.id ?? null;
};

export const listWords = async (): Promise<SavedWord[]> => {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>(
    "SELECT * FROM saved_words ORDER BY created_at DESC",
  );
  return rows.map(fromRow);
};

export const countWords = async (): Promise<number> => {
  const db = await getDb();
  const row = await db.getFirstAsync<{ n: number }>(
    "SELECT COUNT(*) AS n FROM saved_words",
  );
  return row?.n ?? 0;
};

export const getWord = async (id: number): Promise<SavedWord | null> => {
  const db = await getDb();
  const row = await db.getFirstAsync<Row>(
    "SELECT * FROM saved_words WHERE id = ?",
    [id],
  );
  return row ? fromRow(row) : null;
};

/**
 * Words to review now: those already due, oldest due first, then new ones in
 * the order they were saved, at most `newLimit` of them.
 */
export const dueWords = async (
  now: number,
  newLimit: number,
): Promise<SavedWord[]> => {
  const db = await getDb();
  const due = await db.getAllAsync<Row>(
    "SELECT * FROM saved_words WHERE due_at IS NOT NULL AND due_at <= ? ORDER BY due_at",
    [now],
  );
  const fresh = await db.getAllAsync<Row>(
    "SELECT * FROM saved_words WHERE due_at IS NULL ORDER BY created_at LIMIT ?",
    [newLimit],
  );
  return [...due, ...fresh].map(fromRow);
};

/** What `dueWords(now, NEW_PER_SESSION)` would return, counted. */
export const countDue = async (now: number): Promise<number> => {
  const db = await getDb();
  const row = await db.getFirstAsync<{ due: number; fresh: number }>(
    `SELECT
       SUM(CASE WHEN due_at IS NOT NULL AND due_at <= ? THEN 1 ELSE 0 END) AS due,
       SUM(CASE WHEN due_at IS NULL THEN 1 ELSE 0 END) AS fresh
     FROM saved_words`,
    [now],
  );
  return (row?.due ?? 0) + Math.min(row?.fresh ?? 0, NEW_PER_SESSION);
};

export const saveReview = async (id: number, r: ReviewState) => {
  const db = await getDb();
  await db.runAsync(
    "UPDATE saved_words SET due_at = ?, interval_days = ?, ease = ?, reps = ?, lapses = ? WHERE id = ?",
    [r.dueAt, r.intervalDays, r.ease, r.reps, r.lapses, id],
  );
  bump();
};
