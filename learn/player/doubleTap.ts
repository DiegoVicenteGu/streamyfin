// Tap classifier for the player surface: a single tap toggles the controls
// (after a short wait), two quick taps on the same half seek, and further
// quick taps on that half keep seeking (like YouTube), each adding a step.

export type Side = "left" | "right";

export type DoubleTapOptions = {
  delay: number;
  onSingle: () => void;
  /** `count` is the number of seek steps in the current streak (1, 2, 3…). */
  onDouble: (side: Side, count: number) => void;
  now?: () => number;
  schedule?: (fn: () => void, ms: number) => unknown;
  cancel?: (handle: unknown) => void;
};

export const createDoubleTapDetector = ({
  delay,
  onSingle,
  onDouble,
  now = Date.now,
  schedule = (fn, ms) => setTimeout(fn, ms),
  cancel = (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
}: DoubleTapOptions) => {
  let pending: { side: Side; at: number; handle: unknown } | null = null;
  let streak: { side: Side; until: number; count: number } | null = null;

  const tap = (side: Side) => {
    const t = now();
    if (streak && streak.side === side && t <= streak.until) {
      streak = { side, until: t + delay, count: streak.count + 1 };
      onDouble(side, streak.count);
      return;
    }
    streak = null;
    if (pending && pending.side === side && t - pending.at <= delay) {
      cancel(pending.handle);
      pending = null;
      streak = { side, until: t + delay, count: 1 };
      onDouble(side, 1);
      return;
    }
    if (pending) {
      // A tap on the other half: the first one was a plain tap.
      cancel(pending.handle);
      pending = null;
      onSingle();
    }
    const handle = schedule(() => {
      pending = null;
      onSingle();
    }, delay);
    pending = { side, at: t, handle };
  };

  const dispose = () => {
    if (pending) cancel(pending.handle);
    pending = null;
    streak = null;
  };

  return { tap, dispose };
};
