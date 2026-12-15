import {
  Agent as MastraAgent,
  type AgentConfig,
  type SubAgent,
  type ToolsInput,
} from "@mastra/core/agent";
import type { AnyWorkflow } from "@mastra/core/workflows";

import type { BaseAgentDefinition } from "../interfaces/base-agent-definition.interface.js";
import type { AnyMastraTool } from "../types/any-mastra-tool.type.js";
import type { BaseAgentConfig } from "../types/base-agent-config.type.js";
import type { BaseAgentConstructor } from "../types/base-agent-constructor.type.js";
import { normalizeAgentCapabilities } from "../utils/normalize-agent-capabilities.util.js";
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
        ...(tools !== undefined
          ? {
              tools: normalizeAgentCapabilities<ToolsInput, AnyMastraTool>(
                tools,
                "tool",
              ),
            }
          : {}),
        ...(agents !== undefined
          ? {
              agents: normalizeAgentCapabilities<
                Record<string, SubAgent<string, unknown>>,
                SubAgent
              >(agents, "agent"),
            }
          : {}),
        ...(workflows !== undefined
          ? {
              workflows: normalizeAgentCapabilities<
                Record<string, AnyWorkflow>,
                AnyWorkflow
              >(workflows, "workflow") as AgentConfig["workflows"],
            }
          : {}),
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
