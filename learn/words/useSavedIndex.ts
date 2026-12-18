// The saved words as an index for underlining them in subtitles, re-read
// whenever a word is saved or deleted.
import { useEffect, useState } from "react";
import { learnLog } from "../debug/log";
import {
  buildSavedIndex,
  EMPTY_SAVED_INDEX,
  type SavedIndex,
} from "./highlight";
import { getDb, useSavedWordsVersion } from "./store";

export const useSavedIndex = (enabled: boolean): SavedIndex => {
  const version = useSavedWordsVersion();
  const [index, setIndex] = useState<SavedIndex>(EMPTY_SAVED_INDEX);
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    (async () => {
      const db = await getDb();
      const rows = await db.getAllAsync<{ text: string; lemma: string | null }>(
        "SELECT text, lemma FROM saved_words",
      );
      if (!cancelled) setIndex(buildSavedIndex(rows));
    })().catch((e) => learnLog("warn", "No se pudieron leer las guardadas", e));
    return () => {
      cancelled = true;
    };
  }, [enabled, version]);
  return index;
};
