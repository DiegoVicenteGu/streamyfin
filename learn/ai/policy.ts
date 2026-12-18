// What the offline queue does with a request that just failed.

/** A queued request that failed this often for a non-network reason is dropped. */
export const MAX_QUEUE_ATTEMPTS = 3;

export type FailureKind = "retry" | "key" | "refused" | "other";

export const afterFailure = (
  kind: FailureKind,
  attempts: number,
): "stop" | "drop" | "keep" => {
  // No network or a bad key affects every request: try again later.
  if (kind === "retry" || kind === "key") return "stop";
  return attempts + 1 >= MAX_QUEUE_ATTEMPTS ? "drop" : "keep";
};
