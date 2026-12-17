// Finds the text subtitle tracks the learning overlay shows (original +
// translation) and loads them as cues, online from Jellyfin or offline from
// the files the downloader saved next to the video.
import type { Api } from "@jellyfin/sdk";
import type {
  MediaSourceInfo,
  MediaStream,
} from "@jellyfin/sdk/lib/generated-client/models";
import { File } from "expo-file-system";
import { learnLog } from "../debug/log";
import { type Cue, parseSubtitles } from "./parse";

export type SubtitleTrackChoice = {
  stream: MediaStream;
  /** Where the text comes from, for the debug screen. */
  url: string;
  local: boolean;
};

const IMAGE_CODECS = new Set([
  "pgssub",
  "hdmv_pgs_subtitle",
  "pgs",
  "dvdsub",
  "dvd_subtitle",
  "vobsub",
  "dvbsub",
  "dvb_subtitle",
  "xsub",
]);

export const isTextSubtitle = (s: MediaStream): boolean =>
  s.Type === "Subtitle" &&
  (s.IsTextSubtitleStream === true ||
    (s.IsTextSubtitleStream !== false &&
      !IMAGE_CODECS.has((s.Codec ?? "").toLowerCase())));

const langOf = (s: MediaStream) => (s.Language ?? "").toLowerCase();

const matchesLanguage = (s: MediaStream, langs: string[]) => {
  const l = langOf(s);
  return l !== "" && langs.some((x) => l === x || l.startsWith(`${x}-`));
};

// Prefer full subtitles over forced (signs only) and SDH (sound cues).
const rank = (s: MediaStream) =>
  (s.IsForced ? 4 : 0) +
  (s.IsHearingImpaired ? 1 : 0) +
  (s.IsDefault ? 0 : 0.5);

const best = (streams: MediaStream[]) =>
  [...streams].sort((a, b) => rank(a) - rank(b))[0];

export const pickTracks = (
  mediaSource: MediaSourceInfo | null | undefined,
  opts: {
    selectedIndex?: number;
    primaryLanguages: string[];
    secondaryLanguages: string[];
  },
): { primary?: MediaStream; secondary?: MediaStream; all: MediaStream[] } => {
  const all = (mediaSource?.MediaStreams ?? []).filter(isTextSubtitle);
  const selected = all.find((s) => s.Index === opts.selectedIndex);
  // The track the user picked in the player wins when it is in the
  // learning language; otherwise the language preference decides.
  const primary =
    selected && matchesLanguage(selected, opts.primaryLanguages)
      ? selected
      : (best(all.filter((s) => matchesLanguage(s, opts.primaryLanguages))) ??
        selected);
  const secondary = best(
    all.filter(
      (s) => s !== primary && matchesLanguage(s, opts.secondaryLanguages),
    ),
  );
  return { primary, secondary, all };
};

export const describeTrack = (s?: MediaStream) =>
  s
    ? `#${s.Index} ${s.Language ?? "?"} ${s.Codec ?? "?"} ${s.DeliveryMethod ?? ""}${s.IsForced ? " forced" : ""}${s.IsHearingImpaired ? " SDH" : ""}${s.IsExternal ? " ext" : ""} "${s.DisplayTitle ?? ""}"`
    : "(ninguna)";

export const resolveTrackUrl = (
  stream: MediaStream,
  ctx: {
    api: Api | null | undefined;
    itemId: string;
    mediaSourceId?: string | null;
    offline: boolean;
  },
): SubtitleTrackChoice | undefined => {
  const delivery = stream.DeliveryUrl;
  if (delivery?.startsWith("file://") || (ctx.offline && delivery)) {
    return { stream, url: delivery, local: true };
  }
  if (ctx.offline) return undefined;
  if (!ctx.api) return undefined;
  if (delivery && stream.DeliveryMethod === "External") {
    const url = stream.IsExternalUrl
      ? delivery
      : `${ctx.api.basePath}${delivery}`;
    return { stream, url, local: false };
  }
  // Embedded text track: Jellyfin extracts and converts it on request.
  if (!ctx.mediaSourceId || stream.Index === undefined) return undefined;
  const url = `${ctx.api.basePath}/Videos/${ctx.itemId}/${ctx.mediaSourceId}/Subtitles/${stream.Index}/0/Stream.vtt`;
  return { stream, url, local: false };
};

const cache = new Map<string, Cue[]>();

export const loadCues = async (
  choice: SubtitleTrackChoice,
  api: Api | null | undefined,
): Promise<Cue[]> => {
  const hit = cache.get(choice.url);
  if (hit) return hit;
  const started = Date.now();
  let text: string;
  if (choice.local) {
    text = await new File(choice.url).text();
  } else {
    if (!api) throw new Error("Sin sesión de Jellyfin");
    // Through the SDK's axios: it carries the auth and any custom headers.
    const res = await api.axiosInstance.get<string>(choice.url, {
      responseType: "text",
      transformResponse: (d) => d,
      headers: { Authorization: api.authorizationHeader },
    });
    text = res.data;
  }
  const cues = parseSubtitles(text);
  learnLog("info", "Subtítulo cargado", {
    track: describeTrack(choice.stream),
    local: choice.local,
    bytes: text.length,
    cues: cues.length,
    ms: Date.now() - started,
    first: cues[0]
      ? `${cues[0].start.toFixed(1)}s ${cues[0].lines.join(" / ")}`
      : null,
  });
  if (cues.length === 0) {
    learnLog("warn", "El subtítulo no tiene frases legibles", {
      head: text.slice(0, 200),
    });
  }
  cache.set(choice.url, cues);
  return cues;
};
