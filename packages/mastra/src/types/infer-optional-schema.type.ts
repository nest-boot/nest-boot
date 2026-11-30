import type { InferPublicSchema, PublicSchema } from "@mastra/core/schema";

export type InferOptionalSchema<TSchema extends PublicSchema | undefined> =
  TSchema extends PublicSchema ? InferPublicSchema<TSchema> : unknown;
