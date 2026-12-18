// Calls Claude straight from the phone with the user's own key: no server of
// ours in between, so it works wherever the phone has internet.
import Anthropic from "@anthropic-ai/sdk";
import type { FailureKind } from "./policy";
import {
  buildUserMessage,
  type ExplainInput,
  type Explanation,
  OUTPUT_SCHEMA,
  parseExplanation,
  SYSTEM_PROMPT,
} from "./prompt";

export type AiModel = "claude-opus-5-5" | "claude-haiku-5-5";

export const AI_MODELS: { id: AiModel; label: string }[] = [
  { id: "claude-opus-5-5", label: "Opus 5.5 · la mejor" },
  { id: "claude-haiku-5-5", label: "Haiku 5.5 · la más barata" },
];

/**
 * Why a request failed. `retry` ones (no network, rate limit, overloaded) go
 * to the offline queue; the rest need the user to act.
 */
export class ExplainError extends Error {
  constructor(
    readonly kind: FailureKind,
    message: string,
  ) {
    super(message);
  }
}

let cached: { key: string; client: Anthropic } | null = null;
const clientFor = (apiKey: string) => {
  if (cached?.key !== apiKey) {
    cached = {
      key: apiKey,
      client: new Anthropic({ apiKey, timeout: 60_000, maxRetries: 1 }),
    };
  }
  return cached.client;
};

const classify = (e: unknown): ExplainError => {
  if (e instanceof ExplainError) return e;
  if (e instanceof Anthropic.AuthenticationError) {
    return new ExplainError("key", "La clave de API no es válida.");
  }
  if (e instanceof Anthropic.PermissionDeniedError) {
    return new ExplainError(
      "key",
      "La clave no tiene permiso para este modelo.",
    );
  }
  if (
    e instanceof Anthropic.RateLimitError ||
    e instanceof Anthropic.InternalServerError ||
    e instanceof Anthropic.APIConnectionError
  ) {
    return new ExplainError("retry", "Sin conexión con Claude.");
  }
  if (e instanceof Anthropic.APIError) {
    // 400s carry the reason (no credit left, among others) in the message.
    return new ExplainError("other", e.message);
  }
  return new ExplainError("other", String((e as Error)?.message ?? e));
};

export const requestExplanation = async (
  apiKey: string,
  model: AiModel,
  input: ExplainInput,
): Promise<Explanation> => {
  try {
    const response = await clientFor(apiKey).beta.messages.create({
      model,
      max_tokens: 8000,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: buildUserMessage(input) }],
      output_config: {
        effort: "low",
        format: { type: "json_schema", schema: OUTPUT_SCHEMA },
      },
      // Opus may decline an innocent line on a safety false positive; the API
      // then answers it with another model inside the same request.
      ...(model === "claude-opus-5-5"
        ? {
            betas: ["server-side-fallback-2026-07-01"],
            fallbacks: "default" as const,
          }
        : {}),
    });
    if (response.stop_reason === "refusal") {
      throw new ExplainError("refused", "Claude no ha querido explicar esto.");
    }
    if (response.stop_reason === "max_tokens") {
      throw new ExplainError("other", "La respuesta se ha cortado.");
    }
    const text = response.content
      .map((b) => (b.type === "text" ? b.text : ""))
      .join("");
    return parseExplanation(text);
  } catch (e) {
    throw classify(e);
  }
};

/** Checks a key with a free request. Resolves to an error message, or null. */
export const checkApiKey = async (
  apiKey: string,
  model: AiModel,
): Promise<string | null> => {
  try {
    await clientFor(apiKey).models.retrieve(model);
    return null;
  } catch (e) {
    const err = classify(e);
    return err.kind === "retry" ? null : err.message;
  }
};
