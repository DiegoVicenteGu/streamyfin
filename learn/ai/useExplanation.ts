// State of the detailed explanation for the selection on the study card: a
// stored one shows at once, a new one is fetched only when asked for.
import { useCallback, useEffect, useRef, useState } from "react";
import { ExplainError } from "./client";
import { type ExplainInput, type Explanation, explanationKey } from "./prompt";
import { explain, startExplainQueue } from "./queue";
import { getCachedExplanation, isQueued, useExplainVersion } from "./store";

export type ExplanationState =
  | { state: "idle" }
  | { state: "loading" }
  | { state: "queued" }
  | { state: "done"; explanation: Explanation }
  | { state: "error"; message: string; needsKey: boolean };

export const useExplanation = (input: ExplainInput) => {
  const [state, setState] = useState<ExplanationState>({ state: "idle" });
  const version = useExplainVersion();
  const key = explanationKey(input.text, input.sentence);
  const shownKey = useRef<string | null>(null);

  useEffect(() => startExplainQueue(), []);

  // Picks up a stored answer, including one the queue just completed.
  useEffect(() => {
    let cancelled = false;
    const sameSelection = shownKey.current === key;
    shownKey.current = key;
    if (!sameSelection) setState({ state: "idle" });
    (async () => {
      const cached = await getCachedExplanation(key);
      if (cancelled) return;
      if (cached) {
        setState({ state: "done", explanation: cached });
        return;
      }
      const queued = await isQueued(key);
      if (cancelled) return;
      setState((prev) =>
        queued
          ? { state: "queued" }
          : sameSelection &&
              (prev.state === "loading" || prev.state === "error")
            ? prev
            : { state: "idle" },
      );
    })().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [key, version]);

  const request = useCallback(() => {
    setState({ state: "loading" });
    // An answer that arrives after the user moved to another word is stored
    // but not shown.
    const current = () => shownKey.current === key;
    explain(input).then(
      (r) =>
        current() &&
        setState(
          r.state === "done"
            ? { state: "done", explanation: r.explanation }
            : { state: "queued" },
        ),
      (e) =>
        current() &&
        setState({
          state: "error",
          message: e instanceof ExplainError ? e.message : String(e),
          needsKey: e instanceof ExplainError && e.kind === "key",
        }),
    );
    // input is rebuilt on every render; the key names the same request.
  }, [key]);

  return { ...state, request } as ExplanationState & { request: () => void };
};
