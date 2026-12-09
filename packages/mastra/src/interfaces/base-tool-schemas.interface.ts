import type { SnakeCaseIdentifier } from "@nest-boot/common";

import type { SchemaLike } from "../types/schema-like.type.js";

/** Static definition (`id`, `title`, `description`, and schemas) passed exclusively to `BaseTool(definition)`. */
export interface BaseToolSchemas<
  TInputSchema extends SchemaLike = undefined,
  TOutputSchema extends SchemaLike = undefined,
  TSuspendSchema extends SchemaLike = undefined,
  TResumeSchema extends SchemaLike = undefined,
  TRequestContextSchema extends SchemaLike = undefined,
  TId extends string = never,
> {
  /** Unique lowercase snake_case identifier for the tool. Defaults to snake_case of the concrete subclass name without the trailing `Tool` suffix. */
  id?: TId & SnakeCaseIdentifier<TId>;
  /** Display name for UIs and MCP clients. Never sent to the model. */
  title?: string;
  /** Description of what the tool does. */
  description: string;
  /** Optional schema for validating input parameters. */
  inputSchema?: TInputSchema;
  /** Optional schema for validating output structure. */
  outputSchema?: TOutputSchema;
  /** Optional schema for suspend operation data. */
  suspendSchema?: TSuspendSchema;
  /** Optional schema for resume operation data. */
  resumeSchema?: TResumeSchema;
  /** Optional schema for validating request context values. */
  requestContextSchema?: TRequestContextSchema;
}
