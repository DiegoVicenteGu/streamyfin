// Turns raw dictionary groups into what the study card shows: a few short
// Spanish meanings up front, and a tidy list behind "Ver más significados".
// Grammar notes ("Pasado simple del verbo shall") and English glosses are the
// dictionary's own bookkeeping and only confuse a learner, so they go.
import type { LookupGroup, Sense } from "./dictionary";

const GRAMMAR_NOTE =
  /^(tiempo|pasado|participio|gerundio|plural|forma|tercera persona|primera persona|segunda persona|presente|pretérito|comparativo|superlativo|para expresar|usado para|se usa|se emplea|indica|abreviatura|contracción|variante|grafía)\b/i;
// Spanish text never needs these words; the English Wiktionary sometimes puts
// an English note in the Spanish slot ("Conditional form of deber").
const ENGLISH_HINT = /\b(form|of|the|tense|used|to|with|or)\b/i;

const cleanItem = (s: string) =>
  s
    .replace(/\s*\([^)]*\)\s*/g, " ")
    .replace(/[.;:]+$/, "")
    .replace(/\s+/g, " ")
    .trim();

const lowerFirst = (s: string) =>
  s.length > 1 && s[1] !== s[1].toUpperCase()
    ? s[0].toLowerCase() + s.slice(1)
    : s;

const usable = (s: string) =>
  s.length > 0 && !GRAMMAR_NOTE.test(s) && !ENGLISH_HINT.test(s);

/** The Spanish items of one sense, split, cleaned, notes dropped. */
export const senseItems = (sense: Sense): string[] => {
  const raw = Array.isArray(sense.es) ? sense.es : sense.es ? [sense.es] : [];
  const out: string[] = [];
  for (const r of raw) {
    if (GRAMMAR_NOTE.test(r.trim())) continue;
    for (const part of r.split(/[,;]/)) {
      const item = lowerFirst(cleanItem(part));
      if (usable(item) && !out.includes(item)) out.push(item);
    }
  }
  return out;
};

const usableSenses = (e: LookupGroup["entries"][number]) =>
  e.senses.filter((s) => senseItems(s).length > 0).length;

const groupHeadline = (groups: LookupGroup[], max: number): string[] => {
  const out: string[] = [];
  // Entries with more meanings first: a word's everyday use has many senses,
  // a rare one ("tell" the mound) only one or two. Within an entry the
  // dictionary's own order holds, which puts the common sense first.
  const entries = groups
    .flatMap((g) => g.entries)
    .map((e, i) => {
      const n = usableSenses(e);
      // A full Spanish Wiktionary entry is written for learners and lists
      // the everyday sense first; the English one's translation tables
      // start with whatever sense its editors filed first.
      const curated = e.source === "es" && n >= 3 ? 1 : 0;
      return { e, n, curated, i };
    })
    .sort((a, b) => b.curated - a.curated || b.n - a.n || a.i - b.i);
  for (const { e } of entries) {
    for (const s of e.senses) {
      for (const item of senseItems(s)) {
        // The headline is for quick reading: one to three words each.
        if (item.split(" ").length > 3) continue;
        if (!out.includes(item)) out.push(item);
        if (out.length >= max) return out;
      }
    }
  }
  return out;
};

/** Up to `max` short meanings for the headline ("deber · debería · tener que"). */
export const headlineMeanings = (groups: LookupGroup[], max = 4): string[] => {
  // A direct hit explains the word as written; a lemma reached through it
  // ("went" → "go") only fills in when the direct hit says nothing usable.
  const direct = groupHeadline(
    groups.filter((g) => !g.via),
    max,
  );
  return direct.length > 0 ? direct : groupHeadline(groups, max);
};

const POS: [RegExp, string][] = [
  // Before "verb", which "adverbio" also contains.
  [/adverbio|adverb/i, "adverbio"],
  [/verb/i, "verbo"],
  [/sustantivo|noun|nombre/i, "sustantivo"],
  [/adjetivo|adjective/i, "adjetivo"],
  [/pronombre|pronoun/i, "pronombre"],
  [/preposici|preposition/i, "preposición"],
  [/conjunci|conjunction/i, "conjunción"],
  [/interjecci|interjection/i, "interjección"],
  [/locuci|phrase|expresi/i, "expresión"],
  [/art[ií]culo|article|determin/i, "determinante"],
];

export const simplePos = (pos: string | null): string => {
  if (!pos) return "otros";
  for (const [re, label] of POS) if (re.test(pos)) return label;
  return pos.toLowerCase();
};

export type DetailSection = { title: string; lines: string[] };

/**
 * The expanded list: one section per word (the lemma gets its own when it
 * differs) and per simple part of speech, each line a sense in Spanish.
 */
export const detailSections = (
  groups: LookupGroup[],
  maxLines = 6,
): DetailSection[] => {
  const sections: DetailSection[] = [];
  for (const g of groups) {
    const byPos = new Map<string, string[]>();
    for (const e of g.entries) {
      const pos = simplePos(e.pos);
      const lines = byPos.get(pos) ?? [];
      for (const s of e.senses) {
        const items = senseItems(s);
        if (items.length === 0) continue;
        const line = items.join(", ");
        if (!lines.includes(line) && lines.length < maxLines) lines.push(line);
      }
      byPos.set(pos, lines);
    }
    for (const [pos, lines] of byPos) {
      if (lines.length === 0) continue;
      sections.push({ title: g.via ? `${pos} · ${g.headword}` : pos, lines });
    }
  }
  return sections;
};

/** "went" → "go": shown when the word as written has nothing of its own. */
export const lemmaOf = (groups: LookupGroup[]): string | null => {
  const lemma = groups.find((g) => g.via);
  if (!lemma) return null;
  const directHasMeaning = groups.some(
    (g) =>
      !g.via &&
      g.entries.some((e) => e.senses.some((s) => senseItems(s).length > 0)),
  );
  return directHasMeaning ? null : lemma.headword;
};

export const firstIpa = (groups: LookupGroup[]): string | null => {
  for (const g of groups) for (const e of g.entries) if (e.ipa) return e.ipa;
  return null;
};
