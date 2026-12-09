import type { AgentConfig, SubAgent, ToolsInput } from "@mastra/core/agent";
import type { DynamicArgument } from "@mastra/core/types";
import type { AnyWorkflow } from "@mastra/core/workflows";

import type { AnyMastraTool } from "./any-mastra-tool.type.js";

/** Runtime configuration passed exclusively to `super(config)` inside a `BaseAgent` subclass. */
export type BaseAgentConfig = Omit<
  AgentConfig,
  "id" | "name" | "description" | "tools" | "agents" | "workflows"
> & {
  tools?: DynamicArgument<ToolsInput | readonly AnyMastraTool[]>;
  agents?: DynamicArgument<
    Record<string, SubAgent<string, unknown>> | readonly SubAgent[]
  >;
  workflows?: DynamicArgument<
    Record<string, AnyWorkflow> | readonly AnyWorkflow[]
  >;
};
