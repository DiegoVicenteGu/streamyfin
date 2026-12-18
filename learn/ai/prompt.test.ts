import { buildUserMessage, explanationKey, parseExplanation } from "./prompt";

describe("buildUserMessage", () => {
  it("puts the context lines around the selection", () => {
    const msg = buildUserMessage({
      text: "figure out",
      sentence: "We'll figure it out tomorrow.",
      before: "What now?",
      after: "",
      title: "The Office",
      position: 754,
    });
    expect(msg).toBe(
      [
        "<title>The Office (at 12:34)</title>",
        "<previous_line>What now?</previous_line>",
        "<line>We'll figure it out tomorrow.</line>",
        "<selection>figure out</selection>",
      ].join("\n"),
    );
  });

  it("shows hours for long items", () => {
    const msg = buildUserMessage({
      text: "a",
      sentence: "b",
      before: "",
      after: "",
      title: "Film",
      position: 3725,
    });
    expect(msg).toContain("(at 1:02:05)");
  });
});

describe("explanationKey", () => {
  it("ignores case and surrounding space of the selection", () => {
    expect(explanationKey(" Run ", "Run!")).toBe(explanationKey("run", "Run!"));
  });
});

describe("parseExplanation", () => {
  it("reads a full answer", () => {
    const e = parseExplanation(
      JSON.stringify({
        meaning: " resolver ",
        translation: "Lo resolveremos mañana.",
        notes: "",
        examples: [{ en: "I'll figure it out.", es: "Ya lo resolveré." }, 3],
      }),
    );
    expect(e).toEqual({
      meaning: "resolver",
      translation: "Lo resolveremos mañana.",
      notes: "",
      examples: [{ en: "I'll figure it out.", es: "Ya lo resolveré." }],
    });
  });

  it("rejects an answer without meaning", () => {
    expect(() => parseExplanation('{"translation":"x"}')).toThrow();
  });
});
