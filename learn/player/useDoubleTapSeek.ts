// Glue between the Classic player's controls and the double-tap detector.
import { useCallback, useEffect, useMemo, useRef } from "react";
import type { SharedValue } from "react-native-reanimated";
import { learnLog } from "../debug/log";
import { useLearnSettings } from "../store/settings";
import { createDoubleTapDetector, type Side } from "./doubleTap";

const TAP_DELAY_MS = 280;

/**
 * Returns a `tap(side)` to call on every tap of the player surface, or null
 * when double-tap seeking is off (callers then toggle the controls directly).
 */
export const useDoubleTap = (
  onSingle: () => void,
  onDouble: (side: Side, count: number) => void,
): ((side: Side) => void) | null => {
  const { doubleTapSeek } = useLearnSettings();
  // Callbacks change every render; the detector keeps its state across them.
  const single = useRef(onSingle);
  const double = useRef(onDouble);
  single.current = onSingle;
  double.current = onDouble;
  const detector = useMemo(
    () =>
      createDoubleTapDetector({
        delay: TAP_DELAY_MS,
        onSingle: () => single.current(),
        onDouble: (side, n) => double.current(side, n),
      }),
    [],
  );
  useEffect(() => detector.dispose, [detector]);
  return doubleTapSeek ? detector.tap : null;
};

/**
 * Seeks by the learning settings' step. A streak of taps builds on the target
 * of the previous one: the progress shared value lags behind a seek just made.
 */
export const useStepSeek = ({
  progress,
  seek,
  play,
  isPlaying,
}: {
  progress: SharedValue<number>;
  seek: (ms: number) => void;
  play: () => void;
  isPlaying: boolean;
}) => {
  const { doubleTapSeconds } = useLearnSettings();
  const last = useRef<{ target: number; at: number } | null>(null);
  return useCallback(
    (side: Side) => {
      const step = doubleTapSeconds * 1000 * (side === "right" ? 1 : -1);
      const now = Date.now();
      const base =
        last.current && now - last.current.at < 1500
          ? last.current.target
          : progress.get();
      const target = Math.max(0, base + step);
      last.current = { target, at: now };
      learnLog("debug", "Doble toque", { side, from: base, to: target });
      seek(target);
      if (isPlaying) play();
    },
    [doubleTapSeconds, progress, seek, play, isPlaying],
  );
};
