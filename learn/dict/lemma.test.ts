import { lemmaCandidates } from "./lemma";

const has = (word: string, lemma: string) =>
  expect(lemmaCandidates(word)).toContain(lemma);

describe("lemmaCandidates", () => {
  it("keeps the word itself first", () => {
    expect(lemmaCandidates("Running")[0]).toBe("running");
  });
  it("covers regular inflections", () => {
    has("running", "run");
    has("stopped", "stop");
    has("making", "make");
    has("played", "play");
    has("cities", "city");
    has("carried", "carry");
    has("boxes", "box");
    has("dogs", "dog");
    has("bigger", "big");
    has("happiest", "happy");
    has("quickly", "quick");
    has("easily", "easy");
    has("lying", "lie");
    has("wolves", "wolf");
    has("knives", "knife");
  });
  it("strips possessives and contractions", () => {
    has("john's", "john");
    has("you’re", "you");
    has("we'll", "we");
    has("don't", "do");
    has("won't", "will");
  });
  it("does not shorten words ending in a double letter it should keep", () => {
    expect(lemmaCandidates("killed")).toContain("kill");
    expect(lemmaCandidates("killed")).not.toContain("kil");
  });
});
