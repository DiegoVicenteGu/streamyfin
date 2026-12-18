import { NEW_REVIEW_STATE } from "../review/schedule";
import {
  EMPTY_DOC,
  mergeDocs,
  parseDoc,
  type SyncDoc,
  type SyncWord,
  sameDoc,
  TOMBSTONE_DAYS,
  wordUid,
} from "./merge";

const NOW = 1_800_000_000_000;
const DAY = 86_400_000;

const word = (text: string, updatedAt: number, extra = {}): SyncWord => ({
  ...NEW_REVIEW_STATE,
  uid: wordUid(text, "A line."),
  text,
  lemma: null,
  meaning: null,
  ipa: null,
  sentence: "A line.",
  sentenceTranslation: null,
  itemId: null,
  title: null,
  position: null,
  createdAt: updatedAt,
  updatedAt,
  ...extra,
});

const doc = (words: SyncWord[], deleted = {}): SyncDoc => ({
  v: 1,
  words,
  deleted,
});

describe("wordUid", () => {
  it("is the same for the same word and line, whatever the case", () => {
    expect(wordUid("Give up", "Never give up.")).toBe(
      wordUid("give up ", "Never give up."),
    );
    expect(wordUid("give", "Line one.")).not.toBe(wordUid("give", "Line two."));
  });
});

describe("mergeDocs", () => {
  it("joins the words of both sides", () => {
    const m = mergeDocs(doc([word("a", 1)]), doc([word("b", 2)]), NOW);
    expect(m.words.map((w) => w.text)).toEqual(["a", "b"]);
  });

  it("keeps the newer edit of the same word", () => {
    const reviewed = word("a", 5, { reps: 2 });
    const m = mergeDocs(doc([word("a", 1)]), doc([reviewed]), NOW);
    expect(m.words).toEqual([reviewed]);
    expect(mergeDocs(doc([reviewed]), doc([word("a", 1)]), NOW).words).toEqual([
      reviewed,
    ]);
  });

  it("drops a word deleted after its last edit", () => {
    const a = word("a", 5);
    const m = mergeDocs(doc([a]), doc([], { [a.uid]: NOW - DAY }), NOW);
    expect(m.words).toEqual([]);
    expect(m.deleted[a.uid]).toBe(NOW - DAY);
  });

  it("keeps a word saved again after it was deleted", () => {
    const a = word("a", NOW);
    const m = mergeDocs(doc([], { [a.uid]: NOW - DAY }), doc([a]), NOW);
    expect(m.words).toEqual([a]);
  });

  it("forgets old tombstones", () => {
    const old = NOW - (TOMBSTONE_DAYS + 1) * DAY;
    expect(mergeDocs(doc([], { x: old }), EMPTY_DOC, NOW).deleted).toEqual({});
  });

  it("gives the same result whichever side comes first", () => {
    const a = doc([word("a", 1), word("b", 3)], { z: NOW - DAY });
    const b = doc([word("b", 2), word("c", 4)]);
    expect(sameDoc(mergeDocs(a, b, NOW), mergeDocs(b, a, NOW))).toBe(true);
  });
});

describe("parseDoc", () => {
  it("reads what it wrote and rejects anything else", () => {
    const d = doc([word("a", 1)], { q: 3 });
    expect(parseDoc(JSON.stringify(d))).toEqual(d);
    expect(parseDoc("not json")).toEqual(EMPTY_DOC);
    expect(parseDoc(JSON.stringify({ v: 2, words: [] }))).toEqual(EMPTY_DOC);
    expect(parseDoc(null)).toEqual(EMPTY_DOC);
  });
});
