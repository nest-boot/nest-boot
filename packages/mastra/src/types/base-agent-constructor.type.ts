import type { Agent as MastraAgent } from "@mastra/core/agent";

import type { BaseAgentConfig } from "./base-agent-config.type.js";

/** Constructor type returned by the `BaseAgent(definition)` class factory. */
export type BaseAgentConstructor = abstract new (
  config: BaseAgentConfig,
) => MastraAgent;
