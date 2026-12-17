// Which cues are on screen now. The player reports its position about once
// a second; between reports the time is extrapolated from the wall clock so
// lines change when they should instead of up to a second late.
import { useEffect, useRef, useState } from "react";
import {
  runOnJS,
  type SharedValue,
  useAnimatedReaction,
} from "react-native-reanimated";
import { setLearnLive } from "../debug/log";
import { activeCues, type Cue } from "./parse";

const TICK_MS = 100;
// Never extrapolate further than this past the last report (stalls, buffering).
const MAX_EXTRAPOLATION_MS = 1500;

const sameCues = (a: Cue[], b: Cue[]) =>
  a.length === b.length && a.every((c, i) => c === b[i]);

export const useCueClock = ({
  progress,
  isPlaying,
  speed,
  delaySeconds,
  primary,
  secondary,
  frozen,
}: {
  /** Milliseconds, as the player's controls use it. */
  progress: SharedValue<number>;
  isPlaying: boolean;
  speed: number;
  delaySeconds: number;
  primary: Cue[] | null;
  secondary: Cue[] | null;
  /** While the user studies a line, keep it on screen. */
  frozen: boolean;
}) => {
  const anchor = useRef({ pos: 0, at: Date.now() });
  const live = useRef({ isPlaying, speed, delaySeconds });
  live.current = { isPlaying, speed, delaySeconds };
  const [current, setCurrent] = useState<{ p: Cue[]; s: Cue[] }>({
    p: [],
    s: [],
  });

  const onTick = (pos: number) => {
    anchor.current = { pos, at: Date.now() };
  };
  useAnimatedReaction(
    () => progress.get(),
    (value, previous) => {
      if (value !== previous) runOnJS(onTick)(value);
    },
    [],
  );

  const estimate = () => {
    const { pos, at } = anchor.current;
    if (!live.current.isPlaying) return pos;
    const elapsed = Math.min(Date.now() - at, MAX_EXTRAPOLATION_MS);
    return pos + elapsed * live.current.speed;
  };

  // A pause or speed change re-anchors so the extrapolation restarts from
  // now, measured with the state that held until this change.
  const previous = useRef({ isPlaying, speed });
  useEffect(() => {
    const { pos, at } = anchor.current;
    const was = previous.current;
    const elapsed = was.isPlaying
      ? Math.min(Date.now() - at, MAX_EXTRAPOLATION_MS) * was.speed
      : 0;
    anchor.current = { pos: pos + elapsed, at: Date.now() };
    previous.current = { isPlaying, speed };
  }, [isPlaying, speed]);

  useEffect(() => {
    if (!primary || frozen) return;
    let lastLive = 0;
    const id = setInterval(() => {
      const t = estimate() / 1000 - live.current.delaySeconds;
      const p = activeCues(primary, t);
      const s = secondary ? activeCues(secondary, t) : [];
      setCurrent((prev) =>
        sameCues(prev.p, p) && sameCues(prev.s, s) ? prev : { p, s },
      );
      const now = Date.now();
      if (now - lastLive > 1000) {
        lastLive = now;
        setLearnLive("Tiempo", `${t.toFixed(2)} s`);
        setLearnLive(
          "Frase",
          p.map((c) => c.lines.join(" / ")).join(" | ") || "—",
        );
      }
    }, TICK_MS);
    return () => clearInterval(id);
  }, [primary, secondary, frozen]);

  return current;
};
