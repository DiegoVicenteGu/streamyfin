// When a saved word comes back for review. Two answers only: "Otra vez"
// brings it back in a few minutes and shortens its future gaps a little;
// "La sabía" spaces it out, 1 day, then 3, then growing by its ease.
export type ReviewState = {
  /** Epoch ms; null for a word never reviewed, which is due at once. */
  dueAt: number | null;
  intervalDays: number;
  ease: number;
  reps: number;
  lapses: number;
};

export type Grade = "again" | "good";

export const NEW_REVIEW_STATE: ReviewState = {
  dueAt: null,
  intervalDays: 0,
  ease: 2.5,
  reps: 0,
  lapses: 0,
};

export const AGAIN_MINUTES = 10;
/** New words brought into one review session. */
export const NEW_PER_SESSION = 20;
export const MIN_EASE = 1.3;
const EASE_PENALTY = 0.2;
const FIRST_DAYS = 1;
const SECOND_DAYS = 3;
const DAY_MS = 86_400_000;

export const nextReview = (
  state: ReviewState,
  grade: Grade,
  now: number,
): ReviewState => {
  if (grade === "again") {
    return {
      dueAt: now + AGAIN_MINUTES * 60_000,
      intervalDays: 0,
      ease: Math.max(MIN_EASE, state.ease - EASE_PENALTY),
      reps: 0,
      lapses: state.lapses + (state.reps > 0 ? 1 : 0),
    };
  }
  const intervalDays =
    state.reps === 0
      ? FIRST_DAYS
      : state.reps === 1
        ? SECOND_DAYS
        : Math.round(Math.max(state.intervalDays, 1) * state.ease);
  return {
    dueAt: now + intervalDays * DAY_MS,
    intervalDays,
    ease: state.ease,
    reps: state.reps + 1,
    lapses: state.lapses,
  };
};

/** "hoy", "mañana", "en 5 días": when a word comes back. */
export const describeDue = (dueAt: number | null, now: number): string => {
  if (dueAt === null || dueAt <= now) return "para repasar";
  const days = Math.round((dueAt - now) / DAY_MS);
  if (days < 1) return "hoy";
  if (days === 1) return "mañana";
  if (days < 30) return `en ${days} días`;
  const months = Math.round(days / 30);
  return months === 1 ? "en un mes" : `en ${months} meses`;
};
