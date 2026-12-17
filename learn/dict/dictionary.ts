// The offline English → Spanish dictionary: downloaded once from the fork's
// GitHub release into Documents/SQLite, then read with expo-sqlite.
import { Directory, File, Paths } from "expo-file-system";
import type { SQLiteDatabase } from "expo-sqlite";
import { useSyncExternalStore } from "react";
import { learnLog } from "../debug/log";
import { lemmaCandidates } from "./lemma";

export const DICT_NAME = "lingoflix-dict-v1.sqlite";
export const DICT_URL = `https://github.com/DiegoVicenteGu/streamyfin/releases/download/dict-v1/${DICT_NAME}`;

export type Sense = { es?: string | string[]; en?: string };
export type DictEntry = {
  word: string;
  pos: string | null;
  ipa: string | null;
  source: "es" | "en";
  senses: Sense[];
};
export type LookupGroup = {
  headword: string;
  /** Set when the word was reached through an inflection ("went" → "go"). */
  via?: string;
  entries: DictEntry[];
};

export type DictState =
  | { status: "missing" }
  | { status: "downloading" }
  | { status: "ready" }
  | { status: "error"; message: string };

let state: DictState = { status: "missing" };
const listeners = new Set<() => void>();
const setState = (next: DictState) => {
  state = next;
  for (const l of listeners) l();
};
export const useDictState = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );

// Where expo-sqlite looks for a database by name (its defaultDatabaseDirectory).
const sqliteDir = () => new Directory(Paths.document, "SQLite");
const dictFile = () => new File(sqliteDir(), DICT_NAME);

let dbPromise: Promise<SQLiteDatabase> | null = null;

const openDb = async (): Promise<SQLiteDatabase> => {
  const SQLite = await import("expo-sqlite");
  return SQLite.openDatabaseAsync(DICT_NAME, { useNewConnection: true });
};

/** Downloads the dictionary if it is not on the device yet, then opens it. */
export const ensureDictionary = (): Promise<SQLiteDatabase> => {
  if (dbPromise) return dbPromise;
  dbPromise = (async () => {
    const file = dictFile();
    if (!file.exists || (file.size ?? 0) < 1_000_000) {
      setState({ status: "downloading" });
      const started = Date.now();
      const dir = sqliteDir();
      if (!dir.exists) dir.create({ intermediates: true });
      if (file.exists) file.delete();
      const partial = new File(dir, `${DICT_NAME}.part`);
      if (partial.exists) partial.delete();
      await File.downloadFileAsync(DICT_URL, partial);
      partial.move(file);
      learnLog("info", "Diccionario descargado", {
        bytes: file.size,
        ms: Date.now() - started,
      });
    }
    const db = await openDb();
    setState({ status: "ready" });
    return db;
  })().catch((e) => {
    dbPromise = null;
    learnLog("error", "No se pudo preparar el diccionario", e);
    setState({ status: "error", message: String(e?.message ?? e) });
    throw e;
  });
  return dbPromise;
};

/** Opens the dictionary only if it is already downloaded (no network). */
export const dictionaryIfPresent = async (): Promise<SQLiteDatabase | null> => {
  if (state.status === "ready" || dictFile().exists) {
    return ensureDictionary().catch(() => null);
  }
  return null;
};

type Row = {
  word: string;
  pos: string | null;
  ipa: string | null;
  source: "es" | "en";
  senses: string;
};

const toEntry = (r: Row): DictEntry => ({
  word: r.word,
  pos: r.pos,
  ipa: r.ipa,
  source: r.source,
  senses: JSON.parse(r.senses) as Sense[],
});

// Spanish glosses first: they read best for a Spanish speaker.
const sortEntries = (a: DictEntry, b: DictEntry) =>
  a.source === b.source ? 0 : a.source === "es" ? -1 : 1;

/**
 * Looks a word or phrase up: the text as written, then the lemmas the forms
 * table knows ("went" → "go"), then the guesses of the fallback lemmatizer.
 */
export const lookup = async (
  db: SQLiteDatabase,
  text: string,
): Promise<LookupGroup[]> => {
  const query = text.toLowerCase().replace(/’/g, "'").trim();
  const groups: LookupGroup[] = [];
  const seen = new Set<string>();

  const entriesFor = async (word: string) =>
    (
      await db.getAllAsync<Row>(
        "SELECT word, pos, ipa, source, senses FROM entries WHERE word = ? COLLATE NOCASE LIMIT 12",
        [word],
      )
    )
      .map(toEntry)
      .sort(sortEntries);

  const addGroup = async (headword: string, via?: string) => {
    const key = headword.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    const entries = await entriesFor(headword);
    if (entries.length > 0) groups.push({ headword, via, entries });
  };

  await addGroup(query);

  const forms = await db.getAllAsync<{ lemma: string }>(
    "SELECT DISTINCT lemma FROM forms WHERE form = ? LIMIT 4",
    [query],
  );
  for (const { lemma } of forms) await addGroup(lemma, query);

  if (groups.length === 0) {
    for (const candidate of lemmaCandidates(query).slice(1)) {
      await addGroup(candidate, query);
      if (groups.length > 0) break;
    }
  }
  return groups;
};

/** The first few Spanish words for a quick line ("torpe, embarazoso"). */
export const shortMeaning = (groups: LookupGroup[]): string | null => {
  const out: string[] = [];
  for (const g of groups) {
    for (const e of g.entries) {
      for (const s of e.senses) {
        const es = Array.isArray(s.es) ? s.es : s.es ? [s.es] : [];
        for (const w of es) {
          const clean = w.replace(/\.$/, "");
          if (clean && !out.includes(clean)) out.push(clean);
          if (out.length >= 4) return out.join(", ");
        }
      }
    }
  }
  return out.length ? out.join(", ") : null;
};
