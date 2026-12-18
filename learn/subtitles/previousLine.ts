// "Previous line": back to the start of the line just heard. The line that
// began under a second ago is too new to be the one missed, so the one before
// it is taken; pressing again soon after steps one more line back.
import type { Cue } from "./parse";

/** How recent a line may start and still count as not yet heard, seconds. */
export const JUST_STARTED_S = 1;

/**
 * Start (cue time, seconds) of the line to go back to, or null when there is
 * none. `chainFrom` is the start returned by a press made a moment ago.
 */
export const previousLineStart = (
  cues: Cue[],
  time: number,
  chainFrom?: number | null,
): number | null => {
  const limit = chainFrom ?? time - JUST_STARTED_S;
  let found: Cue | undefined;
  for (const c of cues) {
    if (chainFrom == null ? c.start <= limit : c.start < limit) found = c;
    else break;
  }
  return found ? found.start : null;
};
