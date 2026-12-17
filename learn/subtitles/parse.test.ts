import { activeCues, cleanMarkup, detectFormat, parseSubtitles } from "./parse";
import { normalizeWord, tokenize } from "./tokenize";

describe("parseSubtitles", () => {
  it("parses SRT with BOM, CRLF, tags and multiple lines", () => {
    const srt =
      "﻿1\r\n00:00:01,500 --> 00:00:03,000\r\n<i>Hello</i> there,\r\nGeneral Kenobi!\r\n\r\n" +
      '2\r\n00:01:02,250 --> 00:01:04,000\r\n{\\an8}You&apos;re a <font color="red">bold</font> one.\r\n';
    const cues = parseSubtitles(srt);
    expect(detectFormat(srt)).toBe("srt");
    expect(cues).toEqual([
      { start: 1.5, end: 3, lines: ["Hello there,", "General Kenobi!"] },
      { start: 62.25, end: 64, lines: ["You're a bold one."] },
    ]);
  });

  it("parses WebVTT: header, NOTE, short timestamps, cue settings, voice tags", () => {
    const vtt = [
      "WEBVTT",
      "",
      "NOTE a comment",
      "",
      "STYLE",
      "::cue { color: yellow }",
      "",
      "intro",
      "00:05.000 --> 00:06.500 align:start line:0",
      "<v Bob>I'm <c.loud>here</c></v>",
      "",
      "01:00:00.000 --> 01:00:01.000",
      "Late &amp; last",
    ].join("\n");
    const cues = parseSubtitles(vtt);
    expect(detectFormat(vtt)).toBe("vtt");
    expect(cues).toEqual([
      { start: 5, end: 6.5, lines: ["I'm here"] },
      { start: 3600, end: 3601, lines: ["Late & last"] },
    ]);
  });

  it("parses ASS: custom Format order, commas in text, \\N breaks, skips drawings and comments", () => {
    const ass = [
      "[Script Info]",
      "Title: test",
      "",
      "[V4+ Styles]",
      "Format: Name, Fontname",
      "Style: Default,Arial",
      "",
      "[Events]",
      "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
      "Comment: 0,0:00:00.00,0:00:01.00,Default,,0,0,0,,ignored",
      "Dialogue: 0,0:00:02.50,0:00:04.00,Default,,0,0,0,,{\\i1}Well,{\\i0} well,\\Nwell.",
      "Dialogue: 0,0:00:05.00,0:00:06.00,Default,,0,0,0,,{\\p1}m 0 0 l 100 0{\\p0}",
      "Dialogue: 0,0:00:01.00,0:00:02.00,Default,,0,0,0,,First\\hone",
    ].join("\n");
    expect(detectFormat(ass)).toBe("ass");
    expect(parseSubtitles(ass)).toEqual([
      { start: 1, end: 2, lines: ["First one"] },
      { start: 2.5, end: 4, lines: ["Well, well,", "well."] },
    ]);
  });

  it("drops empty and zero-length cues", () => {
    const srt =
      "1\n00:00:01,000 --> 00:00:02,000\n<i></i>\n\n2\n00:00:03,000 --> 00:00:03,000\nzero\n";
    expect(parseSubtitles(srt)).toEqual([]);
  });
});

describe("activeCues", () => {
  const cues = parseSubtitles(
    "1\n00:00:01,000 --> 00:00:03,000\nA\n\n2\n00:00:02,000 --> 00:00:04,000\nB\n\n3\n00:00:10,000 --> 00:00:11,000\nC\n",
  );
  it("finds nothing before, between and after", () => {
    expect(activeCues(cues, 0.5)).toEqual([]);
    expect(activeCues(cues, 5)).toEqual([]);
    expect(activeCues(cues, 20)).toEqual([]);
  });
  it("finds overlapping cues in order, end exclusive", () => {
    expect(activeCues(cues, 2.5).map((c) => c.lines[0])).toEqual(["A", "B"]);
    expect(activeCues(cues, 3).map((c) => c.lines[0])).toEqual(["B"]);
    expect(activeCues(cues, 10).map((c) => c.lines[0])).toEqual(["C"]);
  });
});

describe("tokenize", () => {
  it("keeps contractions and hyphens inside words", () => {
    const tokens = tokenize("Don’t go — it's well-known, right?");
    expect(tokens.filter((t) => t.isWord).map((t) => t.text)).toEqual([
      "Don’t",
      "go",
      "it's",
      "well-known",
      "right",
    ]);
    expect(tokens.map((t) => t.text).join("")).toBe(
      "Don’t go — it's well-known, right?",
    );
    expect(tokens.map((t) => t.index)).toEqual(tokens.map((_, i) => i));
  });
  it("normalizes for lookup", () => {
    expect(normalizeWord("Don’t")).toBe("don't");
  });
  it("cleanMarkup decodes numeric entities", () => {
    expect(cleanMarkup("caf&#233; &#x2014; ok")).toBe("café — ok");
  });
});
