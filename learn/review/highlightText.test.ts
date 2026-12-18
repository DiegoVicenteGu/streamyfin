import { highlightIn } from "./highlightText";

describe("highlightIn", () => {
  it("finds the word whatever its case", () => {
    expect(highlightIn("Run, Forrest, run!", "forrest")).toEqual({
      before: "Run, ",
      match: "Forrest",
      after: ", run!",
    });
  });

  it("skips matches inside a longer word", () => {
    expect(highlightIn("Another one, and one more.", "one")?.before).toBe(
      "Another ",
    );
  });

  it("matches curly apostrophes and phrases", () => {
    expect(highlightIn("I don’t give up.", "don't give")?.match).toBe(
      "don’t give",
    );
  });

  it("answers null when the text is not there", () => {
    expect(highlightIn("Hello there.", "bye")).toBeNull();
  });
});
