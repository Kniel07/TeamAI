/**
 * Model map for the Vercel AI Gateway (D20). Ids are gateway "provider/model" strings.
 * A bot with model = null uses DEFAULT_MODEL. Changing providers is a one-file change.
 */
export const MODELS = {
  "anthropic/claude-sonnet-5-5": { label: "Sonnet 5.5 · balanced", short: "Sonnet 5.5" },
  "anthropic/claude-opus-5-5": { label: "Opus 5.5 · deepest", short: "Opus 5.5" },
  "anthropic/claude-haiku-5-5": { label: "Haiku 5.5 · fastest", short: "Haiku 5.5" },
} as const;

export type ModelId = keyof typeof MODELS;
export const MODEL_IDS = Object.keys(MODELS) as [ModelId, ...ModelId[]];
export const DEFAULT_MODEL: ModelId = "anthropic/claude-sonnet-5-5";
