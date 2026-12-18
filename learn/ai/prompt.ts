// What is sent to Claude for a detailed explanation, and how its answer is
// read back. Kept free of the SDK so it can be tested on its own.

export type ExplainInput = {
  /** The word or phrase the user selected. */
  text: string;
  /** The whole subtitle line it came from. */
  sentence: string;
  /** Lines just before and after, for context. */
  before: string;
  after: string;
  title: string | null;
  /** Seconds into the item. */
  position: number | null;
};

export type Explanation = {
  /** What the selection means here, in Spanish. */
  meaning: string;
  /** Natural Spanish translation of the line. */
  translation: string;
  /** Register, idiom, phrasal verb, grammar or wordplay; may be empty. */
  notes: string;
  examples: { en: string; es: string }[];
};

export const SYSTEM_PROMPT = `You help a native Spanish speaker (Spain) learn English while watching films and series with English subtitles.
The user tapped a word or phrase in a subtitle line. Explain it in Spanish, for that exact context:
- meaning: what it means in this line, in one or two short sentences. If it is part of a phrasal verb, idiom or set phrase, explain the whole expression.
- translation: a natural Spanish translation of the whole subtitle line, as a person from Spain would say it.
- notes: only what helps a learner here: register (informal, slang, rude, formal), the base form if it is inflected, a grammar point, a pun or cultural reference, or a common confusion. Two or three short sentences at most. Leave it empty if there is nothing useful to add.
- examples: two or three short, everyday English sentences using it with the same meaning, each with its Spanish translation.
Write plainly, with no Markdown.`;

export const OUTPUT_SCHEMA = {
  type: "object",
  properties: {
    meaning: { type: "string" },
    translation: { type: "string" },
    notes: { type: "string" },
    examples: {
      type: "array",
      items: {
        type: "object",
        properties: {
          en: { type: "string" },
          es: { type: "string" },
        },
        required: ["en", "es"],
        additionalProperties: false,
      },
    },
  },
  required: ["meaning", "translation", "notes", "examples"],
  additionalProperties: false,
} as const;

const clock = (seconds: number) => {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
};

export const buildUserMessage = (input: ExplainInput) => {
  const parts: string[] = [];
  if (input.title) {
    parts.push(
      `<title>${input.title}${input.position != null ? ` (at ${clock(input.position)})` : ""}</title>`,
    );
  }
  if (input.before)
    parts.push(`<previous_line>${input.before}</previous_line>`);
  parts.push(`<line>${input.sentence}</line>`);
  if (input.after) parts.push(`<next_line>${input.after}</next_line>`);
  parts.push(`<selection>${input.text}</selection>`);
  return parts.join("\n");
};

/** One cache entry per selection and line, whatever the model. */
export const explanationKey = (text: string, sentence: string) =>
  `${text.trim().toLowerCase()}\u0000${sentence.trim()}`;

const isString = (v: unknown): v is string => typeof v === "string";

/** Reads Claude's JSON answer; throws if it is not the expected shape. */
export const parseExplanation = (raw: string): Explanation => {
  const data: unknown = JSON.parse(raw);
  if (typeof data !== "object" || data === null) {
    throw new Error("Respuesta sin formato");
  }
  const d = data as Record<string, unknown>;
  if (!isString(d.meaning) || !isString(d.translation)) {
    throw new Error("Respuesta incompleta");
  }
  const examples = Array.isArray(d.examples)
    ? d.examples.filter(
        (e): e is { en: string; es: string } =>
          typeof e === "object" &&
          e !== null &&
          isString((e as Record<string, unknown>).en) &&
          isString((e as Record<string, unknown>).es),
      )
    : [];
  return {
    meaning: d.meaning.trim(),
    translation: d.translation.trim(),
    notes: isString(d.notes) ? d.notes.trim() : "",
    examples: examples.map((e) => ({ en: e.en.trim(), es: e.es.trim() })),
  };
};
