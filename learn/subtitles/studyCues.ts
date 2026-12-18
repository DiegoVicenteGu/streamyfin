// The study track on screen, shared with the player's controls: the overlay
// publishes it, the "previous line" button reads it. Null while the overlay
// shows nothing (off, no English text track, still loading).
import { useSyncExternalStore } from "react";
import type { Cue } from "./parse";

type StudyCues = { cues: Cue[]; delaySeconds: number } | null;

let current: StudyCues = null;
const listeners = new Set<() => void>();

export const setStudyCues = (next: StudyCues) => {
  if (
    current?.cues === next?.cues &&
    current?.delaySeconds === next?.delaySeconds
  ) {
    return;
  }
  current = next;
  for (const l of listeners) l();
};

export const getStudyCues = (): StudyCues => current;

export const useHasStudyCues = (): boolean =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current !== null,
  );
