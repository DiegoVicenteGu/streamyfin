// How many words a review session would show now, for the "Repasar" buttons.
import { useEffect, useState } from "react";
import { countDue, useSavedWordsVersion } from "../words/store";

export const useDueCount = (): number | null => {
  const version = useSavedWordsVersion();
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    let cancelled = false;
    countDue(Date.now())
      .then((n) => !cancelled && setCount(n))
      .catch(() => !cancelled && setCount(null));
    return () => {
      cancelled = true;
    };
  }, [version]);
  return count;
};
