// Tappable subtitles drawn over the Classic player. Tap a word to study it;
// long-press a word and tap another to take the phrase between them. Only
// the English line is drawn; the Spanish track, when there is one, is read
// for the study card. Words saved before are underlined.
import type { Api } from "@jellyfin/sdk";
import type { MediaSourceInfo } from "@jellyfin/sdk/lib/generated-client/models";
import {
  type RefObject,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { Text, useWindowDimensions, View } from "react-native";
import type { SharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "@/hooks/useSafeAreaInsets";
import type { MpvPlayerViewRef } from "@/modules";
import { useSettings } from "@/utils/atoms/settings";
import { learnLog, setLearnLive } from "../debug/log";
import { useLearnSettings } from "../store/settings";
import type { Cue } from "../subtitles/parse";
import {
  type LineTokens,
  layoutCue,
  textBetween,
} from "../subtitles/selection";
import { setStudyCues } from "../subtitles/studyCues";
import { normalizeWord } from "../subtitles/tokenize";
import { useCueClock } from "../subtitles/useCueClock";
import { useLearnTracks } from "../subtitles/useLearnTracks";
import { savedWordsIn } from "../words/highlight";
import { useSavedIndex } from "../words/useSavedIndex";
import { StudyPanel } from "./StudyPanel";

// Saved before: underlined in the highlight colour, readable on any picture.
const SAVED_WORD_STYLE = {
  textDecorationLine: "underline",
  textDecorationColor: "#facc15",
  color: "#fef08a",
} as const;

type Props = {
  api: Api | null | undefined;
  itemId: string | null | undefined;
  itemTitle?: string | null;
  mediaSource: MediaSourceInfo | null | undefined;
  offline: boolean;
  subtitleIndex: number;
  progress: SharedValue<number>;
  isPlaying: boolean;
  speed: number;
  subtitleDelay: number;
  showControls: boolean;
  isZoomedToFill?: boolean;
  play: () => void;
  pause: () => void;
  playerRef: RefObject<MpvPlayerViewRef | null>;
};

type Selection = {
  cue: Cue;
  lines: LineTokens;
  secondary: string;
  anchor: number;
  from: number;
  to: number;
  phrase: boolean;
  resume: boolean;
};

export const LearnSubtitleOverlay = (props: Props) => {
  const settings = useLearnSettings();
  // The player menu's subtitle size scales our lines too, so one control
  // works whichever subtitles are showing; Ajustes sets the base size.
  const playerScale = useSettings().settings.subtitleSize;
  const fontSize = Math.round(
    settings.fontSize * (Number.isFinite(playerScale) ? playerScale : 1),
  );
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const tracks = useLearnTracks({
    enabled: settings.enabled,
    api: props.api,
    itemId: props.itemId,
    mediaSource: props.mediaSource,
    offline: props.offline,
    subtitleIndex: props.subtitleIndex,
  });
  const [selection, setSelection] = useState<Selection | null>(null);

  const { p: cues, s: secondaryCues } = useCueClock({
    progress: props.progress,
    isPlaying: props.isPlaying,
    speed: props.speed,
    delaySeconds: props.subtitleDelay,
    primary: tracks.primary,
    secondary: tracks.secondary,
    frozen: selection !== null,
  });

  // mpv would draw the same line under ours. Hidden only once our own text
  // is ready, so a failed load still leaves the player's subtitles. The
  // retries cover the player selecting its track after the file loads.
  const { playerRef } = props;
  useEffect(() => {
    if (tracks.status !== "ready") return;
    const hide = () => {
      playerRef.current?.disableSubtitles?.().catch(() => {});
    };
    hide();
    const timers = [800, 2500, 6000].map((ms) => setTimeout(hide, ms));
    learnLog("info", "Subtítulos de mpv ocultos; se pintan los propios");
    return () => timers.forEach(clearTimeout);
  }, [tracks.status, props.subtitleIndex, playerRef]);

  // The "previous line" button in the controls jumps through these.
  const studyReady = settings.enabled && tracks.status === "ready";
  useEffect(() => {
    setStudyCues(
      studyReady && tracks.primary
        ? { cues: tracks.primary, delaySeconds: props.subtitleDelay }
        : null,
    );
  }, [studyReady, tracks.primary, props.subtitleDelay]);
  useEffect(() => () => setStudyCues(null), []);

  const savedIndex = useSavedIndex(studyReady);

  // A new item drops whatever was being studied.
  useEffect(() => setSelection(null), [props.itemId]);

  const shownCues = selection ? [selection.cue] : cues;
  const layouts = useMemo(() => shownCues.map(layoutCue), [shownCues]);
  const saved = useMemo(
    () => layouts.map((lines) => savedWordsIn(lines, savedIndex)),
    [layouts, savedIndex],
  );

  const select = useCallback(
    (cue: Cue, lines: LineTokens, w: number, longPress: boolean) => {
      setSelection((prev) => {
        if (prev && prev.cue === cue && prev.phrase && !longPress) {
          const from = Math.min(prev.anchor, w);
          const to = Math.max(prev.anchor, w);
          return { ...prev, from, to };
        }
        const resume = prev ? prev.resume : props.isPlaying;
        if (!prev && props.isPlaying) props.pause();
        return {
          cue,
          lines,
          secondary: secondaryCues.map((c) => c.lines.join(" ")).join(" "),
          anchor: w,
          from: w,
          to: w,
          phrase: longPress,
          resume,
        };
      });
    },
    [props, secondaryCues],
  );

  const close = useCallback(() => {
    setSelection((prev) => {
      if (prev?.resume) props.play();
      return null;
    });
  }, [props]);

  const selectedText = selection
    ? textBetween(selection.lines, selection.from, selection.to)
    : "";

  // The lines around the studied one, as context for the explanation.
  const neighbours = useMemo(() => {
    const all = tracks.primary ?? [];
    const i = selection ? all.indexOf(selection.cue) : -1;
    const line = (c: Cue | undefined) => (c ? c.lines.join(" ") : "");
    return i < 0
      ? { before: "", after: "" }
      : { before: line(all[i - 1]), after: line(all[i + 1]) };
  }, [tracks.primary, selection]);

  useEffect(() => {
    if (!selection) return;
    const info = {
      text: selectedText,
      lookup: normalizeWord(selectedText),
      sentence: selection.cue.lines.join(" "),
      at: selection.cue.start,
      item: props.itemTitle,
    };
    setLearnLive("Selección", `${info.text} @ ${info.at.toFixed(1)}s`);
    learnLog("debug", "Selección", info);
  }, [selection, selectedText, props.itemTitle]);

  if (!settings.enabled || tracks.status !== "ready") return null;

  // Where the picture is drawn. With bars above and below (portrait), the
  // lines go in the bar under the picture, clear of the video and of the
  // controls at the bottom of the screen; otherwise at the foot of the screen.
  const video = props.mediaSource?.MediaStreams?.find(
    (s) => s.Type === "Video",
  );
  const videoAspect =
    video?.Width && video?.Height ? video.Width / video.Height : 16 / 9;
  const letterboxed =
    !props.isZoomedToFill && windowWidth / windowHeight < videoAspect;
  const videoBottom = letterboxed
    ? (windowHeight + windowWidth / videoAspect) / 2
    : windowHeight;
  const placement = letterboxed
    ? { top: videoBottom + 12 }
    : { bottom: (props.showControls ? 110 : 18) + insets.bottom };
  const sideMargin = letterboxed ? 12 : 40;

  return (
    <View
      pointerEvents='box-none'
      style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }}
    >
      {selection && (
        <StudyPanel
          text={selectedText}
          phrase={selection.from !== selection.to}
          sentence={selection.cue.lines.join(" ")}
          subtitleTranslation={selection.secondary}
          before={neighbours.before}
          after={neighbours.after}
          context={{
            itemId: props.itemId ?? null,
            title: props.itemTitle ?? null,
            position: selection.cue.start,
          }}
          topInset={insets.top}
          wide={letterboxed}
          onClose={close}
        />
      )}
      <View
        pointerEvents='box-none'
        style={{
          position: "absolute",
          left: sideMargin + insets.left,
          right: sideMargin + insets.right,
          ...placement,
          alignItems: "center",
        }}
      >
        {layouts.map((lines, ci) => (
          <View
            key={ci}
            style={{
              backgroundColor: "rgba(0,0,0,0.55)",
              borderRadius: 6,
              paddingHorizontal: 10,
              paddingVertical: 4,
              marginTop: 4,
            }}
          >
            {lines.map((line, li) => (
              <Text
                key={li}
                style={{
                  color: "white",
                  fontSize,
                  fontWeight: "600",
                  textAlign: "center",
                  textShadowColor: "black",
                  textShadowRadius: 3,
                }}
              >
                {line.tokens.map((t) =>
                  t.isWord ? (
                    <Text
                      key={t.index}
                      suppressHighlighting
                      onPress={() => select(shownCues[ci], lines, t.w, false)}
                      onLongPress={() =>
                        select(shownCues[ci], lines, t.w, true)
                      }
                      style={
                        selection &&
                        selection.cue === shownCues[ci] &&
                        t.w >= selection.from &&
                        t.w <= selection.to
                          ? {
                              backgroundColor: "#facc15",
                              color: "black",
                            }
                          : saved[ci]?.has(t.w)
                            ? SAVED_WORD_STYLE
                            : undefined
                      }
                    >
                      {t.text}
                    </Text>
                  ) : (
                    <Text key={t.index}>{t.text}</Text>
                  ),
                )}
              </Text>
            ))}
          </View>
        ))}
      </View>
    </View>
  );
};
