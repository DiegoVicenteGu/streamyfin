// Asking for an explanation, and the offline queue: a request that cannot
// reach Claude is kept and sent again when the connection comes back or the
// app returns to the foreground.
import NetInfo from "@react-native-community/netinfo";
import { AppState } from "react-native";
import { learnLog } from "../debug/log";
import { getLearnSettings } from "../store/settings";
import { ExplainError, requestExplanation } from "./client";
import { getApiKey } from "./key";
import { afterFailure } from "./policy";
import type { ExplainInput, Explanation } from "./prompt";
import {
  dropFromQueue,
  enqueue,
  listQueue,
  markQueueFailure,
  putExplanation,
} from "./store";

export type ExplainResult =
  | { state: "done"; explanation: Explanation }
  | { state: "queued" };

const isOffline = async () => {
  try {
    const s = await NetInfo.fetch();
    return s.isConnected === false || s.isInternetReachable === false;
  } catch {
    return false;
  }
};

export const explain = async (input: ExplainInput): Promise<ExplainResult> => {
  const apiKey = await getApiKey();
  if (!apiKey) {
    throw new ExplainError(
      "key",
      "Pon tu clave de API en Ajustes → Modo aprendizaje.",
    );
  }
  if (await isOffline()) {
    await enqueue(input);
    return { state: "queued" };
  }
  const model = getLearnSettings().aiModel;
  try {
    const explanation = await requestExplanation(apiKey, model, input);
    await putExplanation(input, explanation, model);
    return { state: "done", explanation };
  } catch (e) {
    if (e instanceof ExplainError && e.kind === "retry") {
      await enqueue(input);
      return { state: "queued" };
    }
    throw e;
  }
};

let draining: Promise<void> | null = null;
export const drainQueue = (): Promise<void> => {
  if (!draining) {
    draining = (async () => {
      const apiKey = await getApiKey();
      if (!apiKey) return;
      const pending = await listQueue();
      if (pending.length === 0) return;
      learnLog("info", "Cola de explicaciones", { pendientes: pending.length });
      const model = getLearnSettings().aiModel;
      for (const { key, input, attempts } of pending) {
        try {
          const explanation = await requestExplanation(apiKey, model, input);
          await putExplanation(input, explanation, model);
        } catch (e) {
          const err =
            e instanceof ExplainError
              ? e
              : new ExplainError("other", String(e));
          const action = afterFailure(err.kind, attempts);
          learnLog("warn", "Explicación en cola fallida", {
            text: input.text,
            error: err.message,
            action,
          });
          if (action === "stop") return;
          if (action === "drop") await dropFromQueue(key);
          else await markQueueFailure(key, err.message);
        }
      }
    })()
      .catch((e) => learnLog("error", "Cola de explicaciones", e))
      .finally(() => {
        draining = null;
      });
  }
  return draining;
};

let started = false;
/** Idempotent; called by the screens that use explanations. */
export const startExplainQueue = () => {
  if (started) return;
  started = true;
  NetInfo.addEventListener((s) => {
    if (s.isConnected && s.isInternetReachable !== false) void drainQueue();
  });
  AppState.addEventListener("change", (s) => {
    if (s === "active") void drainQueue();
  });
  void drainQueue();
};
