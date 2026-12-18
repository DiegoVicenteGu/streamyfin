// The Classic player's "previous line" button: back to the start of the line
// just heard, and playing, so it can be heard again.
import { useCallback, useRef } from "react";
import type { SharedValue } from "react-native-reanimated";
import { learnLog } from "../debug/log";
import { previousLineStart } from "../subtitles/previousLine";
import { getStudyCues, useHasStudyCues } from "../subtitles/studyCues";

/** A press this soon after the last one steps one more line back. */
const CHAIN_MS = 2000;

export const usePreviousLine = ({
  progress,
  seek,
  play,
}: {
  /** Milliseconds. */
  progress: SharedValue<number>;
  seek: (ms: number) => void;
  play: () => void;
}): (() => void) | undefined => {
  const available = useHasStudyCues();
  const last = useRef<{ start: number; at: number } | null>(null);
  const goBack = useCallback(() => {
    const study = getStudyCues();
    if (!study) return;
    const now = Date.now();
    const chain =
      last.current && now - last.current.at < CHAIN_MS
        ? last.current.start
        : null;
    const time = progress.get() / 1000 - study.delaySeconds;
    const start = previousLineStart(study.cues, time, chain);
    if (start === null) return;
    last.current = { start, at: now };
    const target = Math.max(0, (start + study.delaySeconds) * 1000);
    learnLog("debug", "Frase anterior", { from: time, to: start });
    seek(target);
    play();
  }, [progress, seek, play]);
  return available ? goBack : undefined;
};
