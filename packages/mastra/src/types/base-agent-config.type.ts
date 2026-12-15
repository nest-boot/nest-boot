import type { AgentConfig, SubAgent } from "@mastra/core/agent";
import type { DynamicArgument } from "@mastra/core/types";
import type { AnyWorkflow } from "@mastra/core/workflows";

import type { AnyMastraTool } from "./any-mastra-tool.type.js";

/** Runtime configuration passed exclusively to `super(config)` inside a `BaseAgent` subclass. */
export type BaseAgentConfig = Omit<
  AgentConfig,
  "id" | "name" | "description" | "tools" | "agents" | "workflows"
> & {
  tools?: DynamicArgument<readonly AnyMastraTool[]>;
  agents?: DynamicArgument<readonly SubAgent[]>;
  workflows?: DynamicArgument<readonly AnyWorkflow[]>;
};
