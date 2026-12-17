// Builds Lingoflix's offline English → Spanish dictionary (SQLite) from the
// Wiktionary extracts of kaikki.org (wiktextract):
//
//   es: Spanish Wiktionary, English words defined in Spanish (best glosses)
//       https://kaikki.org/eswiktionary/Inglés/kaikki.org-dictionary-Inglés.jsonl
//   en: English Wiktionary, English words with their Spanish translations,
//       IPA, and the inflected forms that lead back to a lemma
//       https://kaikki.org/dictionary/English/kaikki.org-dictionary-English.jsonl.gz
//
// bun learn/dict/build-dict.ts <es.jsonl> <en.jsonl.gz> <out.sqlite>
//
// Wiktionary content is CC BY-SA 4.0 / GFDL; the database carries that notice.
import { Database } from "bun:sqlite";
import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";
import { createGunzip } from "node:zlib";

type Json = Record<string, any>;

const [esPath, enPath, outPath] = process.argv.slice(2);
if (!esPath || !enPath || !outPath) {
  console.error("usage: build-dict.ts <es.jsonl> <en.jsonl.gz> <out.sqlite>");
  process.exit(1);
}

const lines = (path: string) =>
  createInterface({
    input: path.endsWith(".gz")
      ? createReadStream(path).pipe(createGunzip())
      : createReadStream(path),
    crlfDelay: Number.POSITIVE_INFINITY,
  });

const POS_ES: Record<string, string> = {
  noun: "sustantivo",
  verb: "verbo",
  adj: "adjetivo",
  adv: "adverbio",
  pron: "pronombre",
  prep: "preposición",
  conj: "conjunción",
  intj: "interjección",
  phrase: "expresión",
  prep_phrase: "expresión",
  proverb: "refrán",
  det: "determinante",
  article: "artículo",
  num: "numeral",
  particle: "partícula",
  contraction: "contracción",
  name: "nombre propio",
};

const pickIpa = (sounds: Json[] | undefined): string | null => {
  if (!sounds) return null;
  const withIpa = sounds.filter((s) => typeof s.ipa === "string");
  const us = withIpa.find((s) =>
    (s.tags ?? []).some((t: string) => /US|General-American/i.test(t)),
  );
  return (us ?? withIpa[0])?.ipa ?? null;
};

const db = new Database(outPath, { create: true });
db.exec(`
  PRAGMA journal_mode = OFF;
  PRAGMA synchronous = OFF;
  DROP TABLE IF EXISTS entries;
  DROP TABLE IF EXISTS forms;
  DROP TABLE IF EXISTS meta;
  -- One row per word and part of speech and source. senses is JSON:
  --   source 'es': [{"es": "Correr."}, ...]
  --   source 'en': [{"en": "To move swiftly", "es": ["correr"]}, ...]
  CREATE TABLE entries (
    word TEXT NOT NULL,
    pos TEXT,
    ipa TEXT,
    source TEXT NOT NULL,
    senses TEXT NOT NULL
  );
  -- Inflected or variant form → lemma (running → run, went → go).
  CREATE TABLE forms (form TEXT NOT NULL, lemma TEXT NOT NULL, tags TEXT);
  CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT);
`);

const insertEntry = db.prepare(
  "INSERT INTO entries (word, pos, ipa, source, senses) VALUES (?, ?, ?, ?, ?)",
);
const insertForm = db.prepare(
  "INSERT INTO forms (form, lemma, tags) VALUES (?, ?, ?)",
);

const clean = (s: string) => s.replace(/\s+/g, " ").trim();

let esCount = 0;
let enCount = 0;
let formCount = 0;
const ipaByWord = new Map<string, string>();
const formRows: [string, string, string][] = [];

// ------------------------------------------------------------ English source
{
  const started = Date.now();
  let n = 0;
  db.exec("BEGIN");
  for await (const line of lines(enPath)) {
    n++;
    if (n % 200000 === 0) {
      console.log(
        `en: ${n} lines, ${enCount} entries, ${Math.round((Date.now() - started) / 1000)}s`,
      );
    }
    if (!line.includes('"lang_code": "en"')) continue;
    let e: Json;
    try {
      e = JSON.parse(line);
    } catch {
      continue;
    }
    if (e.lang_code !== "en" || typeof e.word !== "string") continue;
    const word: string = e.word;
    const ipa = pickIpa(e.sounds);
    if (ipa && !ipaByWord.has(word.toLowerCase())) {
      ipaByWord.set(word.toLowerCase(), ipa);
    }

    // Senses that only say "plural of X" / "past tense of X" become forms.
    for (const s of e.senses ?? []) {
      for (const f of s.form_of ?? s.alt_of ?? []) {
        if (typeof f.word === "string" && f.word !== word) {
          formRows.push([word.toLowerCase(), f.word, (s.tags ?? []).join(" ")]);
        }
      }
    }
    for (const f of e.forms ?? []) {
      const tags: string[] = f.tags ?? [];
      if (
        typeof f.form === "string" &&
        f.form !== word &&
        !tags.some((t) =>
          ["table-tags", "inflection-template", "romanization"].includes(t),
        ) &&
        /^[A-Za-z'’ -]+$/.test(f.form)
      ) {
        formRows.push([f.form.toLowerCase(), word, tags.join(" ")]);
      }
    }

    // Spanish translations, grouped under the sense they translate.
    const bySense = new Map<string, Set<string>>();
    // Recent extracts keep translations on each sense; older ones on the entry.
    const translations: Json[] = [
      ...(e.translations ?? []),
      ...(e.senses ?? []).flatMap((s: Json) => s.translations ?? []),
    ];
    for (const t of translations) {
      if (t.lang_code !== "es" || typeof t.word !== "string") continue;
      const key = clean(t.sense ?? "");
      if (!bySense.has(key)) bySense.set(key, new Set());
      bySense.get(key)?.add(clean(t.word));
    }
    if (bySense.size === 0) continue;
    const senses = [...bySense].map(([en, es]) => ({
      en: en || undefined,
      es: [...es].slice(0, 8),
    }));
    insertEntry.run(
      word,
      POS_ES[e.pos] ?? e.pos ?? null,
      ipa,
      "en",
      JSON.stringify(senses.slice(0, 12)),
    );
    enCount++;
  }
  db.exec("COMMIT");
  console.log(
    `en done: ${enCount} entries in ${Math.round((Date.now() - started) / 1000)}s`,
  );
}

// ------------------------------------------------------------ Spanish source
{
  db.exec("BEGIN");
  for await (const line of lines(esPath)) {
    let e: Json;
    try {
      e = JSON.parse(line);
    } catch {
      continue;
    }
    if (e.lang_code !== "en" || typeof e.word !== "string") continue;
    const senses = (e.senses ?? [])
      .map((s: Json) => clean((s.glosses ?? []).join(" ")))
      .filter((g: string) => g.length > 0)
      .map((g: string) => ({ es: g }));
    if (senses.length === 0) continue;
    for (const f of e.forms ?? []) {
      if (typeof f.form === "string" && f.form !== e.word) {
        formRows.push([f.form.toLowerCase(), e.word, (f.tags ?? []).join(" ")]);
      }
    }
    insertEntry.run(
      e.word,
      (e.pos_title as string | undefined)?.toLowerCase() ??
        POS_ES[e.pos] ??
        null,
      pickIpa(e.sounds) ?? ipaByWord.get(e.word.toLowerCase()) ?? null,
      "es",
      JSON.stringify(senses.slice(0, 12)),
    );
    esCount++;
  }
  db.exec("COMMIT");
  console.log(`es done: ${esCount} entries`);
}

// ------------------------------------------------------------ forms
{
  // Only forms that lead to a word the dictionary can explain.
  const known = new Set(
    (
      db.query("SELECT DISTINCT word FROM entries").all() as { word: string }[]
    ).map((r) => r.word),
  );
  const seen = new Set<string>();
  db.exec("BEGIN");
  for (const [form, lemma, tags] of formRows) {
    if (!known.has(lemma)) continue;
    const key = `${form}\u0000${lemma}`;
    if (seen.has(key)) continue;
    seen.add(key);
    insertForm.run(form, lemma, tags || null);
    formCount++;
  }
  db.exec("COMMIT");
  console.log(`forms: ${formCount}`);
}

db.exec(`
  CREATE INDEX entries_word ON entries (word COLLATE NOCASE);
  CREATE INDEX forms_form ON forms (form);
`);
const meta = db.prepare("INSERT INTO meta (key, value) VALUES (?, ?)");
meta.run("version", "1");
meta.run("built", new Date().toISOString());
meta.run(
  "license",
  "Datos de Wiktionary (es.wiktionary.org, en.wiktionary.org) vía kaikki.org/wiktextract, CC BY-SA 4.0 y GFDL.",
);
meta.run(
  "counts",
  JSON.stringify({ es: esCount, en: enCount, forms: formCount }),
);
db.exec("VACUUM");
db.close();
console.log("written", outPath);
