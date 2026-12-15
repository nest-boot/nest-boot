import { Agent as MastraAgent } from "@mastra/core/agent";

import type { BaseAgentDefinition } from "../interfaces/base-agent-definition.interface.js";
import type { BaseAgentConfig } from "../types/base-agent-config.type.js";
import type { BaseAgentConstructor } from "../types/base-agent-constructor.type.js";
import { normalizeMastraCapabilities } from "../utils/normalize-mastra-capabilities.util.js";
import { resolveMastraId } from "../utils/resolve-mastra-id.util.js";
import { wrapAgentDiscovery } from "../utils/wrap-agent-discovery.util.js";

const BASE_AGENT_MARKER = Symbol("nest-mastra-base-agent");

/**
 * NestJS-native Mastra agent base class factory.
 *
 * `BaseAgent(definition)` owns exclusively static identity metadata (`id`, `name`,
 * `description`) with compile-time `KebabCaseIdentifier` validation on custom `id` values.
 * `super(config)` owns runtime configuration (such as `model`, `instructions`, `tools`,
 * `agents`, `workflows`, `memory`, `skills`) with full access to NestJS DI dependencies,
 * automatically normalizing `tools`, `agents`, and `workflows` arrays into `id`-keyed records
 * and filtering discovered capabilities through `@MastraAuthorize(...)` metadata.
 * Automatically derives `id` from the concrete subclass name in kebab-case (stripping a trailing
 * `Agent` suffix) unless overridden.
 * @param definition - Static agent identity metadata
 * @returns Abstract base class extending Mastra `Agent`
 */
export function BaseAgent<TId extends string = never>(
  definition: BaseAgentDefinition<TId>,
): BaseAgentConstructor {
  abstract class GeneratedBaseAgent extends MastraAgent {
    readonly [BASE_AGENT_MARKER] = true;

    constructor(config: BaseAgentConfig) {
      const { tools, agents, workflows, ...restConfig } = config;
      super({
        ...restConfig,
        id: resolveMastraId("agent", definition.id, new.target.name),
        name: definition.name,
        ...(definition.description !== undefined
          ? { description: definition.description }
          : {}),
        ...(tools && { tools: normalizeMastraCapabilities(tools, "tool") }),
        ...(agents && { agents: normalizeMastraCapabilities(agents, "agent") }),
        ...(workflows && {
          workflows: normalizeMastraCapabilities(workflows, "workflow"),
        }),
      });
      wrapAgentDiscovery(this);
    }
  }

  return GeneratedBaseAgent;
}

Object.defineProperty(BaseAgent, Symbol.hasInstance, {
  value(instance: unknown): boolean {
    return (
      typeof instance === "object" &&
      instance !== null &&
      BASE_AGENT_MARKER in instance
    );
  },
});
