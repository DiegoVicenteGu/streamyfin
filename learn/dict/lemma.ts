// Fallback lemmatizer: the dictionary's forms table knows most inflections
// (went → go, children → child); these rules cover what it misses. Every
// candidate is only a guess the dictionary then confirms or not, so the rules
// can be generous.

const VOWEL = /[aeiou]/;

const add = (out: string[], w: string) => {
  if (w.length >= 2 && !out.includes(w)) out.push(w);
};

export const lemmaCandidates = (input: string): string[] => {
  const w = input.toLowerCase().replace(/’/g, "'").trim();
  const out: string[] = [];
  add(out, w);

  // Possessives and contractions: "John's", "dogs'", "you're", "I'll".
  const base = w
    .replace(/'s$/, "")
    .replace(/s'$/, "s")
    .replace(/n't$/, "")
    .replace(/'(re|ve|ll|d|m)$/, "");
  if (base !== w) add(out, base);
  if (w.endsWith("n't")) {
    const irregular: Record<string, string> = {
      "won't": "will",
      "can't": "can",
      "shan't": "shall",
      "ain't": "be",
    };
    add(out, irregular[w] ?? w.slice(0, -3));
  }

  const v = base;
  const rules: [RegExp, (m: RegExpMatchArray) => string[]][] = [
    [/^(.+)ies$/, (m) => [`${m[1]}y`]],
    [/^(.+)ied$/, (m) => [`${m[1]}y`]],
    [/^(.+)ves$/, (m) => [`${m[1]}f`, `${m[1]}fe`]],
    [/^(.+(?:s|x|z|ch|sh|o))es$/, (m) => [m[1]]],
    [/^(.+[^s])s$/, (m) => [m[1]]],
    [/^(.+)ying$/, (m) => [`${m[1]}ie`, `${m[1]}y`]],
    [/^(.+)ing$/, (m) => undouble(m[1])],
    [/^(.+)ed$/, (m) => undouble(m[1])],
    [/^(.+)iest$/, (m) => [`${m[1]}y`]],
    [/^(.+)ier$/, (m) => [`${m[1]}y`]],
    [/^(.+)est$/, (m) => undouble(m[1])],
    [/^(.+)er$/, (m) => undouble(m[1])],
    [/^(.+)ily$/, (m) => [`${m[1]}y`]],
    [/^(.+)ly$/, (m) => [m[1], `${m[1]}le`]],
  ];
  for (const [re, f] of rules) {
    const m = v.match(re);
    if (m) for (const c of f(m)) add(out, c);
  }
  return out;
};

// stopped → stop, making → make, played → play.
const undouble = (stem: string): string[] => {
  const out = [stem];
  if (/(.)\1$/.test(stem) && !/(ll|ss|ff|zz)$/.test(stem)) {
    out.push(stem.slice(0, -1));
  }
  if (VOWEL.test(stem)) out.push(`${stem}e`);
  return out;
};
