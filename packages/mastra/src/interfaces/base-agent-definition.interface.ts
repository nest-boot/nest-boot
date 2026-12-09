import type { KebabCaseIdentifier } from "@nest-boot/common";

/** Static identity metadata (`id`, `name`, `description`) passed exclusively to `BaseAgent(definition)`. */
export interface BaseAgentDefinition<TId extends string = never> {
  /** Unique lowercase kebab-case identifier for the agent. Defaults to kebab-case of the concrete subclass name without the trailing `Agent` suffix. */
  id?: TId & KebabCaseIdentifier<TId>;
  /** Display name of the agent. */
  name: string;
  /** Optional description of the agent's purpose and capabilities. */
  description?: string;
}
