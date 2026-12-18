// Saved words and phrases, with the context they were met in. Local SQLite
// (Documents/SQLite/lingoflix.db). Detailed explanations land in
// `explanation`. Every device keeps its own copy; ../sync merges them through
// Jellyfin, using `updated_at` and the `deleted_words` tombstones.
import type { SQLiteDatabase } from "expo-sqlite";
import { useSyncExternalStore } from "react";
import { explanationKey } from "../ai/prompt";
import { learnLog } from "../debug/log";
import { NEW_PER_SESSION, type ReviewState } from "../review/schedule";
import type { SyncDoc, SyncWord } from "../sync/merge";
import { TOMBSTONE_DAYS, wordUid } from "../sync/merge";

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

// Columns added after the first release (review in phase 5, sync after);
// ALTER TABLE has no IF NOT EXISTS.
const ADDED_COLUMNS: [string, string][] = [
  ["updated_at", "INTEGER"],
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
        CREATE TABLE IF NOT EXISTS deleted_words (
          uid TEXT PRIMARY KEY,
          deleted_at INTEGER NOT NULL
        );
      `);
      const columns = await db.getAllAsync<{ name: string }>(
        "PRAGMA table_info(saved_words)",
      );
      const have = new Set(columns.map((c) => c.name));
      for (const [name, type] of ADDED_COLUMNS) {
        if (!have.has(name)) {
          await db.execAsync(
            `ALTER TABLE saved_words ADD COLUMN ${name} ${type}`,
          );
        }
      }
      await db.execAsync(
        "UPDATE saved_words SET updated_at = created_at WHERE updated_at IS NULL",
      );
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

// Edits made on this device (save, delete, review), which a sync should send.
const editListeners = new Set<() => void>();
const localEdit = () => {
  bump();
  for (const l of editListeners) l();
};
export const onLocalWordEdit = (l: () => void) => {
  editListeners.add(l);
  return () => {
    editListeners.delete(l);
  };
};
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
      (text, lemma, meaning, ipa, sentence, sentence_translation, item_id, title, position, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
      Date.now(),
    ],
  );
  // An explanation fetched before saving goes with the word.
  await db.runAsync(
    "UPDATE saved_words SET explanation = (SELECT json FROM explanations WHERE key = ?) WHERE id = ?",
    [explanationKey(w.text, w.sentence), res.lastInsertRowId],
  );
  learnLog("info", "Palabra guardada", { text: w.text, title: w.title });
  localEdit();
  return res.lastInsertRowId;
};

export const deleteWord = async (id: number) => {
  const db = await getDb();
  const row = await db.getFirstAsync<{ text: string; sentence: string }>(
    "SELECT text, sentence FROM saved_words WHERE id = ?",
    [id],
  );
  await db.runAsync("DELETE FROM saved_words WHERE id = ?", [id]);
  if (row) {
    await db.runAsync(
      "INSERT OR REPLACE INTO deleted_words (uid, deleted_at) VALUES (?, ?)",
      [wordUid(row.text, row.sentence), Date.now()],
    );
  }
  localEdit();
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
    "UPDATE saved_words SET due_at = ?, interval_days = ?, ease = ?, reps = ?, lapses = ?, updated_at = ? WHERE id = ?",
    [r.dueAt, r.intervalDays, r.ease, r.reps, r.lapses, Date.now(), id],
  );
  localEdit();
};

// --- Sync (../sync) ---------------------------------------------------------

type SyncRow = Row & { updated_at: number | null };

const toSyncWord = (r: SyncRow): SyncWord => ({
  uid: wordUid(r.text, r.sentence),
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
  updatedAt: r.updated_at ?? r.created_at,
  dueAt: r.due_at,
  intervalDays: r.interval_days,
  ease: r.ease,
  reps: r.reps,
  lapses: r.lapses,
});

/** This device's words and tombstones, as a sync document. */
export const localSyncDoc = async (): Promise<SyncDoc> => {
  const db = await getDb();
  const rows = await db.getAllAsync<SyncRow>("SELECT * FROM saved_words");
  const tombs = await db.getAllAsync<{ uid: string; deleted_at: number }>(
    "SELECT uid, deleted_at FROM deleted_words",
  );
  return {
    v: 1,
    words: rows.map(toSyncWord),
    deleted: Object.fromEntries(tombs.map((t) => [t.uid, t.deleted_at])),
  };
};

/**
 * Makes this device's copy match a merged document: newer words overwrite
 * older local ones, missing ones are added, tombstoned ones removed.
 * Explanations stay local and are kept.
 */
export const applySyncDoc = async (doc: SyncDoc): Promise<number> => {
  const db = await getDb();
  let changes = 0;
  await db.withTransactionAsync(async () => {
    const rows = await db.getAllAsync<SyncRow>("SELECT * FROM saved_words");
    const local = new Map(rows.map((r) => [wordUid(r.text, r.sentence), r]));
    // Only a tombstone removes a word: one saved here while the sync ran is
    // not in the document yet, and must stay.
    for (const [uid, r] of local) {
      const deletedAt = doc.deleted[uid];
      if (
        deletedAt !== undefined &&
        deletedAt >= (r.updated_at ?? r.created_at)
      ) {
        await db.runAsync("DELETE FROM saved_words WHERE id = ?", [r.id]);
        changes++;
      }
    }
    for (const w of doc.words) {
      const r = local.get(w.uid);
      const values = [
        w.text,
        w.lemma,
        w.meaning,
        w.ipa,
        w.sentence,
        w.sentenceTranslation,
        w.itemId,
        w.title,
        w.position,
        w.createdAt,
        w.updatedAt,
        w.dueAt,
        w.intervalDays,
        w.ease,
        w.reps,
        w.lapses,
      ];
      if (!r) {
        const res = await db.runAsync(
          `INSERT INTO saved_words
            (text, lemma, meaning, ipa, sentence, sentence_translation, item_id, title, position,
             created_at, updated_at, due_at, interval_days, ease, reps, lapses)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          values,
        );
        await db.runAsync(
          "UPDATE saved_words SET explanation = (SELECT json FROM explanations WHERE key = ?) WHERE id = ?",
          [explanationKey(w.text, w.sentence), res.lastInsertRowId],
        );
        changes++;
      } else if (w.updatedAt > (r.updated_at ?? r.created_at)) {
        await db.runAsync(
          `UPDATE saved_words SET
             text = ?, lemma = ?, meaning = ?, ipa = ?, sentence = ?, sentence_translation = ?,
             item_id = ?, title = ?, position = ?, created_at = ?, updated_at = ?,
             due_at = ?, interval_days = ?, ease = ?, reps = ?, lapses = ?
           WHERE id = ?`,
          [...values, r.id],
        );
        changes++;
      }
    }
    await db.runAsync("DELETE FROM deleted_words WHERE deleted_at < ?", [
      Date.now() - TOMBSTONE_DAYS * 86_400_000,
    ]);
    for (const [uid, at] of Object.entries(doc.deleted)) {
      await db.runAsync(
        `INSERT INTO deleted_words (uid, deleted_at) VALUES (?, ?)
         ON CONFLICT(uid) DO UPDATE SET deleted_at = MAX(deleted_at, excluded.deleted_at)`,
        [uid, at],
      );
    }
  });
  if (changes > 0) bump();
  return changes;
};
