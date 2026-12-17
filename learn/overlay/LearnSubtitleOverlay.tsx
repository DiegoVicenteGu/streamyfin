// Tappable subtitles drawn over the Classic player. Tap a word to study it;
// long-press a word and tap another to take the phrase between them.
import type { Api } from "@jellyfin/sdk";
import type { MediaSourceInfo } from "@jellyfin/sdk/lib/generated-client/models";
import {
  type RefObject,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import type { SharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "@/hooks/useSafeAreaInsets";
import type { MpvPlayerViewRef } from "@/modules";
import { learnLog, setLearnLive } from "../debug/log";
import { useLearnSettings } from "../store/settings";
import type { Cue } from "../subtitles/parse";
import { normalizeWord, type Token, tokenize } from "../subtitles/tokenize";
import { useCueClock } from "../subtitles/useCueClock";
import { useLearnTracks } from "../subtitles/useLearnTracks";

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

type LineTokens = { tokens: (Token & { w: number })[] }[];

const layoutCue = (cue: Cue): LineTokens => {
  let w = 0;
  return cue.lines.map((line) => ({
    tokens: tokenize(line).map((t) => ({ ...t, w: t.isWord ? w++ : -1 })),
  }));
};

const textBetween = (lines: LineTokens, from: number, to: number) => {
  const out: string[] = [];
  for (const { tokens } of lines) {
    let open = false;
    let piece = "";
    for (const t of tokens) {
      if (t.isWord && t.w >= from && t.w <= to) {
        open = true;
        piece += t.text;
      } else if (!t.isWord && open) {
        piece += t.text;
      } else if (t.isWord && t.w > to) {
        break;
      }
    }
    if (piece) out.push(piece.trim().replace(/[\s,;:—–-]+$/u, ""));
  }
  return out.join(" ");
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
    secondary: settings.showSecondary ? tracks.secondary : null,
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

  // A new item drops whatever was being studied.
  useEffect(() => setSelection(null), [props.itemId]);

  const shownCues = selection ? [selection.cue] : cues;
  const layouts = useMemo(() => shownCues.map(layoutCue), [shownCues]);
  const secondaryText = selection
    ? selection.secondary
    : secondaryCues.map((c) => c.lines.join(" ")).join(" ");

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
          selection={selection}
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
                  fontSize: settings.fontSize,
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
        {secondaryText.length > 0 && (
          <Text
            pointerEvents='none'
            style={{
              color: "#fde68a",
              fontSize: Math.round(settings.fontSize * 0.75),
              textAlign: "center",
              marginTop: 4,
              textShadowColor: "black",
              textShadowRadius: 3,
              backgroundColor: "rgba(0,0,0,0.45)",
              paddingHorizontal: 8,
              borderRadius: 4,
            }}
          >
            {secondaryText}
          </Text>
        )}
      </View>
    </View>
  );
};

const StudyPanel = ({
  text,
  selection,
  topInset,
  wide,
  onClose,
}: {
  text: string;
  selection: Selection;
  topInset: number;
  wide: boolean;
  onClose: () => void;
}) => (
  <View
    style={{
      position: "absolute",
      top: 12 + topInset,
      alignSelf: "center",
      width: wide ? "92%" : "70%",
      maxHeight: wide ? "40%" : "55%",
      backgroundColor: "rgba(20,20,24,0.95)",
      borderRadius: 14,
      padding: 16,
    }}
  >
    <ScrollView>
      <Text style={{ color: "white", fontSize: 26, fontWeight: "700" }}>
        {text}
      </Text>
      {!selection.phrase && (
        <Text style={{ color: "#9ca3af", fontSize: 12, marginTop: 2 }}>
          Mantén pulsada una palabra y toca otra para elegir una frase
        </Text>
      )}
      <Text style={{ color: "#d1d5db", fontSize: 15, marginTop: 12 }}>
        {selection.cue.lines.join(" ")}
      </Text>
      {selection.secondary.length > 0 && (
        <Text style={{ color: "#fde68a", fontSize: 15, marginTop: 6 }}>
          {selection.secondary}
        </Text>
      )}
      <Text style={{ color: "#6b7280", fontSize: 12, marginTop: 12 }}>
        Diccionario y traducción llegarán en la fase 3
      </Text>
    </ScrollView>
    <Pressable
      onPress={onClose}
      style={{
        marginTop: 12,
        backgroundColor: "#7c3aed",
        borderRadius: 10,
        paddingVertical: 10,
        alignItems: "center",
      }}
    >
      <Text style={{ color: "white", fontWeight: "600", fontSize: 16 }}>
        Seguir viendo
      </Text>
    </Pressable>
  </View>
);
