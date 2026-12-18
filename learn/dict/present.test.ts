import type { LookupGroup } from "./dictionary";
import {
  detailSections,
  firstIpa,
  headlineMeanings,
  lemmaOf,
  senseItems,
  simplePos,
} from "./present";

// Shaped after what the dictionary returned for "should" on the phone.
const should: LookupGroup[] = [
  {
    headword: "should",
    entries: [
      {
        word: "should",
        pos: "verbo auxiliar",
        ipa: "/ʃəd/",
        source: "es",
        senses: [
          { es: "Habría, debería." },
          { es: "Para expresar una condición." },
        ],
      },
      {
        word: "should",
        pos: "forma verbal",
        ipa: "/ʃəd/",
        source: "es",
        senses: [{ es: "Pasado simple del verbo (to) shall." }],
      },
      {
        word: "should",
        pos: "verb",
        ipa: "/ʃəd/",
        source: "en",
        senses: [
          {
            en: "expressing obligation",
            es: ["deber", "deber de", "tener que", "haber de"],
          },
          { en: "expressing opinion", es: ["Conditional form of deber"] },
          { en: "if; in case of", es: ["si"] },
        ],
      },
    ],
  },
  {
    headword: "shall",
    via: "should",
    entries: [
      {
        word: "shall",
        pos: "verbo modal",
        ipa: "/ʃəl/",
        source: "es",
        senses: [{ es: "Deber." }, { es: "Tener que." }],
      },
    ],
  },
];

describe("study card presentation", () => {
  it("drops grammar notes and English text from a sense", () => {
    expect(senseItems({ es: "Pasado simple del verbo (to) shall." })).toEqual(
      [],
    );
    expect(senseItems({ es: ["Conditional form of deber"] })).toEqual([]);
    expect(senseItems({ es: "Habría, debería." })).toEqual([
      "habría",
      "debería",
    ]);
  });

  it("keeps the headline short and from the word itself", () => {
    expect(headlineMeanings(should)).toEqual([
      "deber",
      "deber de",
      "tener que",
      "haber de",
    ]);
  });

  it("uses the lemma when the word is only an inflection", () => {
    const went: LookupGroup[] = [
      {
        headword: "go",
        via: "went",
        entries: [
          {
            word: "go",
            pos: "verb",
            ipa: "/ɡoʊ/",
            source: "en",
            senses: [{ es: ["ir", "irse"] }],
          },
        ],
      },
    ];
    expect(lemmaOf(went)).toBe("go");
    // The Spanish Wiktionary has "went" itself, but only as a grammar note.
    const wentWithNote: LookupGroup[] = [
      {
        headword: "went",
        entries: [
          {
            word: "went",
            pos: "forma verbal",
            ipa: null,
            source: "es",
            senses: [{ es: "Tiempo pasado del verbo go." }],
          },
        ],
      },
      ...went,
    ];
    expect(lemmaOf(wentWithNote)).toBe("go");
    expect(headlineMeanings(wentWithNote)).toEqual(["ir", "irse"]);
    expect(lemmaOf(should)).toBeNull();
    expect(headlineMeanings(went)).toEqual(["ir", "irse"]);
  });

  it("groups the details by simple part of speech", () => {
    expect(simplePos("verbo auxiliar")).toBe("verbo");
    expect(simplePos("forma verbal")).toBe("verbo");
    expect(simplePos("noun")).toBe("sustantivo");
    expect(simplePos("adverbio")).toBe("adverbio");
    expect(detailSections(should)).toEqual([
      {
        title: "verbo",
        lines: [
          "habría, debería",
          "deber, deber de, tener que, haber de",
          "si",
        ],
      },
      { title: "verbo · shall", lines: ["deber", "tener que"] },
    ]);
    expect(firstIpa(should)).toBe("/ʃəd/");
  });
});
