// Android TV: the study subtitles take some remote keys from the player's
// controls (learn/overlay/useTVStudyRemote). Both read this module, not React
// state, because one key press reaches both handlers in the same tick.
//
// With the controls hidden and study lines on screen: ↑ starts choosing a
// word and ← goes back to the previous line. While choosing, every key is
// the study's, and Back steps out of it instead of leaving the player.

let ready = false;
let active = false;
let onBack: (() => void) | null = null;

/** Study lines are on screen and can take the remote. */
export const setTVStudyReady = (value: boolean) => {
  ready = value;
};
export const isTVStudyReady = () => ready;

/** A word is being chosen or its card is open. */
export const setTVStudyActive = (value: boolean, back?: () => void) => {
  active = value;
  onBack = value ? (back ?? null) : null;
};
export const isTVStudyActive = () => active;

/** Back pressed while studying; true when the study used it. */
export const tvStudyBack = () => {
  if (!active) return false;
  onBack?.();
  return true;
};

/** Keys the controls leave to the study while they are hidden. */
export const tvStudyTakesKey = (eventType: string) =>
  ready && (eventType === "up" || eventType === "left");
