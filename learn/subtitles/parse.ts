// Subtitle parsing for the learning overlay: SRT, WebVTT and ASS/SSA into
// plain-text cues. Styling is dropped on purpose: the overlay draws its own
// text, and every tag left in would end up as a "word" the user can tap.

export type Cue = {
  /** Seconds. */
  start: number;
  /** Seconds. */
  end: number;
  /** Plain text, one entry per displayed line. */
  lines: string[];
};

export type SubtitleFormat = "srt" | "vtt" | "ass";

export const detectFormat = (content: string): SubtitleFormat => {
  const head = content.slice(0, 2000).replace(/^﻿/, "");
  if (/^WEBVTT/.test(head.trimStart())) return "vtt";
  if (/^\[Script Info\]/im.test(head) || /^Dialogue:/m.test(content)) {
    return "ass";
  }
  return "srt";
};

export const parseSubtitles = (
  content: string,
  format: SubtitleFormat = detectFormat(content),
): Cue[] => {
  const text = content.replace(/^﻿/, "").replace(/\r\n?/g, "\n");
  const cues = format === "ass" ? parseAss(text) : parseSrtOrVtt(text);
  return cues
    .filter((c) => c.lines.length > 0 && c.end > c.start)
    .sort((a, b) => a.start - b.start || a.end - b.end);
};

// ---------------------------------------------------------------- SRT / VTT

// 01:02:03,456 | 01:02:03.456 | 02:03.456 (VTT allows omitting the hours)
const TIME = String.raw`(?:(\d+):)?(\d{1,2}):(\d{1,2})[,.](\d{1,3})`;
const TIMING_LINE = new RegExp(`^\\s*${TIME}\\s*-->\\s*${TIME}`);

const toSeconds = (h: string | undefined, m: string, s: string, ms: string) =>
  Number(h ?? 0) * 3600 +
  Number(m) * 60 +
  Number(s) +
  Number(ms.padEnd(3, "0")) / 1000;

const parseSrtOrVtt = (text: string): Cue[] => {
  const cues: Cue[] = [];
  for (const block of text.split(/\n{2,}/)) {
    const rows = block.split("\n");
    const timingAt = rows.findIndex((r) => TIMING_LINE.test(r));
    // Blocks without timing: VTT header, NOTE, STYLE, REGION, stray numbers.
    if (timingAt === -1) continue;
    const m = TIMING_LINE.exec(rows[timingAt]);
    if (!m) continue;
    const start = toSeconds(m[1], m[2], m[3], m[4]);
    const end = toSeconds(m[5], m[6], m[7], m[8]);
    const lines = rows
      .slice(timingAt + 1)
      .map(cleanMarkup)
      .filter((l) => l.length > 0);
    cues.push({ start, end, lines });
  }
  return cues;
};

// ---------------------------------------------------------------- ASS / SSA

const ASS_TIME = /^(\d+):(\d{1,2}):(\d{1,2})[.:](\d{1,3})$/;

const assSeconds = (value: string): number => {
  const m = ASS_TIME.exec(value.trim());
  if (!m) return Number.NaN;
  // Centiseconds in ASS: "0:00:01.50" is 1.5 s.
  const frac = m[4].length === 2 ? Number(m[4]) / 100 : Number(m[4]) / 1000;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + frac;
};

const parseAss = (text: string): Cue[] => {
  const cues: Cue[] = [];
  let inEvents = false;
  let fields: string[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (/^\[.+\]$/.test(line)) {
      inEvents = /^\[events\]$/i.test(line);
      continue;
    }
    if (!inEvents) continue;
    if (/^format:/i.test(line)) {
      fields = line
        .slice(line.indexOf(":") + 1)
        .split(",")
        .map((f) => f.trim().toLowerCase());
      continue;
    }
    if (!/^dialogue:/i.test(line)) continue;
    const order =
      fields.length > 0
        ? fields
        : [
            "layer",
            "start",
            "end",
            "style",
            "name",
            "marginl",
            "marginr",
            "marginv",
            "effect",
            "text",
          ];
    // The text is the last field and may itself contain commas.
    const parts = line.slice(line.indexOf(":") + 1).split(",");
    const head = parts.slice(0, order.length - 1);
    const body = parts.slice(order.length - 1).join(",");
    const value = (name: string) => head[order.indexOf(name)] ?? "";
    const start = assSeconds(value("start"));
    const end = assSeconds(value("end"));
    if (Number.isNaN(start) || Number.isNaN(end)) continue;
    // Vector drawings ({\p1} ... ) are shapes, not words.
    if (/\{[^}]*\\p[1-9][^}]*\}/.test(body)) continue;
    const lines = body
      .replace(/\\h/g, " ")
      .split(/\\[Nn]/)
      .map(cleanMarkup)
      .filter((l) => l.length > 0);
    cues.push({ start, end, lines });
  }
  return cues;
};

// ------------------------------------------------------------------ markup

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  lrm: "",
  rlm: "",
};

export const cleanMarkup = (line: string): string =>
  line
    .replace(/\{[^}]*\}/g, "") // ASS override blocks {\an8}, {\i1}
    .replace(/<[^>]*>/g, "") // <i>, <font …>, <c.yellow>, <v Speaker>
    .replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (whole, code: string) => {
      if (code[0] === "#") {
        const n =
          code[1].toLowerCase() === "x"
            ? Number.parseInt(code.slice(2), 16)
            : Number.parseInt(code.slice(1), 10);
        return Number.isFinite(n) ? String.fromCodePoint(n) : whole;
      }
      return ENTITIES[code.toLowerCase()] ?? whole;
    })
    .replace(/\s+/g, " ")
    .trim();

// ------------------------------------------------------------------ lookup

/**
 * The cues on screen at `time` (seconds), in start order. Usually zero or
 * one; overlapping cues (two speakers) give several.
 */
export const activeCues = (cues: Cue[], time: number): Cue[] => {
  // Last cue starting at or before `time`.
  let lo = 0;
  let hi = cues.length - 1;
  let last = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (cues[mid].start <= time) {
      last = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  const out: Cue[] = [];
  // Overlaps are local: a few cues back is enough.
  for (let i = last; i >= 0 && i > last - 8; i--) {
    if (cues[i].end > time) out.unshift(cues[i]);
  }
  return out;
};
