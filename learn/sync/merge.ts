// Saved words shared between devices through the user's Jellyfin display
// preferences. Each device keeps its own SQLite copy; a sync reads the
// server's copy, merges it with the local one and writes back the result.
//
// A word's id comes from its text and line, so the same word saved from the
// same line on the phone and on the TV is one word. The newer edit (save,
// review) of a word wins; a deletion is kept as a tombstone, which wins over
// any edit made before it.
import type { ReviewState } from "../review/schedule";

export type SyncWord = {
  uid: string;
  text: string;
  lemma: string | null;
  meaning: string | null;
  ipa: string | null;
  sentence: string;
  sentenceTranslation: string | null;
  itemId: string | null;
  title: string | null;
  position: number | null;
  createdAt: number;
  /** Last save or review on any device, epoch ms. */
  updatedAt: number;
} & ReviewState;

export type SyncDoc = {
  v: 1;
  words: SyncWord[];
  /** uid → when it was deleted. */
  deleted: Record<string, number>;
};

export const EMPTY_DOC: SyncDoc = { v: 1, words: [], deleted: {} };

/** Tombstones older than this are forgotten. */
export const TOMBSTONE_DAYS = 180;

// cyrb53: a small 53-bit string hash, plenty for one person's word list.
const hash53 = (s: string) => {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
  h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
  h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
};

/** Same rule as saveWord's duplicate check: text without case, exact line. */
export const wordUid = (text: string, sentence: string) =>
  hash53(`${text.trim().toLowerCase()}\u0000${sentence.trim()}`).toString(36);

export const mergeDocs = (a: SyncDoc, b: SyncDoc, now: number): SyncDoc => {
  const cutoff = now - TOMBSTONE_DAYS * 86_400_000;
  const deleted: Record<string, number> = {};
  for (const src of [a.deleted, b.deleted]) {
    for (const [uid, at] of Object.entries(src)) {
      if (at >= cutoff && at > (deleted[uid] ?? 0)) deleted[uid] = at;
    }
  }
  const words = new Map<string, SyncWord>();
  for (const w of [...a.words, ...b.words]) {
    const prev = words.get(w.uid);
    if (!prev || w.updatedAt > prev.updatedAt) words.set(w.uid, w);
  }
  const kept = [...words.values()]
    .filter((w) => (deleted[w.uid] ?? -1) < w.updatedAt)
    .sort((x, y) => x.createdAt - y.createdAt || (x.uid < y.uid ? -1 : 1));
  return { v: 1, words: kept, deleted };
};

const key = (d: SyncDoc) =>
  JSON.stringify([
    d.words.map((w) => [w.uid, w.updatedAt]),
    Object.entries(d.deleted).sort(),
  ]);

export const sameDoc = (a: SyncDoc, b: SyncDoc) => key(a) === key(b);

export const parseDoc = (raw: string | null | undefined): SyncDoc => {
  if (!raw) return EMPTY_DOC;
  try {
    const d = JSON.parse(raw) as Partial<SyncDoc>;
    if (d?.v !== 1 || !Array.isArray(d.words)) return EMPTY_DOC;
    return {
      v: 1,
      words: d.words.filter(
        (w) =>
          typeof w?.uid === "string" &&
          typeof w.text === "string" &&
          typeof w.sentence === "string" &&
          typeof w.updatedAt === "number",
      ),
      deleted:
        d.deleted && typeof d.deleted === "object" ? { ...d.deleted } : {},
    };
  } catch {
    return EMPTY_DOC;
  }
};
