// Settings of the learning layer, kept in their own MMKV keys ("learn.*") so
// upstream's settings atom never has to know about them.
import { useSyncExternalStore } from "react";
import { storage } from "@/utils/mmkv";
import type { AiModel } from "../ai/client";

export type LearnSettings = {
  /** Draw our own tappable subtitles in the Classic player. */
  enabled: boolean;
  /** Show the second (translation) line under the original. */
  showSecondary: boolean;
  /** ISO 639-2 codes, first match wins. */
  primaryLanguages: string[];
  secondaryLanguages: string[];
  /** Double tap left/right half to seek, and hide the skip buttons. */
  doubleTapSeek: boolean;
  /** Seconds per double tap. */
  doubleTapSeconds: number;
  /** Font size of the original line. */
  fontSize: number;
  /** Model for detailed explanations. */
  aiModel: AiModel;
};

export const LEARN_DEFAULTS: LearnSettings = {
  enabled: true,
  showSecondary: true,
  primaryLanguages: ["eng", "en"],
  secondaryLanguages: ["spa", "es"],
  doubleTapSeek: true,
  doubleTapSeconds: 10,
  fontSize: 22,
  aiModel: "claude-opus-5-5",
};

const KEY = "learn.settings.v1";
const listeners = new Set<() => void>();
let cached: LearnSettings | null = null;

export const getLearnSettings = (): LearnSettings => {
  if (cached) return cached;
  let stored: Partial<LearnSettings> = {};
  try {
    const raw = storage.getString(KEY);
    if (raw) stored = JSON.parse(raw);
  } catch {
    // A corrupt value falls back to the defaults rather than breaking playback.
  }
  cached = { ...LEARN_DEFAULTS, ...stored };
  return cached;
};

export const updateLearnSettings = (patch: Partial<LearnSettings>) => {
  cached = { ...getLearnSettings(), ...patch };
  storage.set(KEY, JSON.stringify(cached));
  for (const l of listeners) l();
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useLearnSettings = (): LearnSettings =>
  useSyncExternalStore(subscribe, getLearnSettings, getLearnSettings);
