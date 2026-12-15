import type { Agent } from "@mastra/core/agent";
import type { DynamicArgument } from "@mastra/core/types";
import type { Workflow } from "@mastra/core/workflows";
import type { MCPServerConfig } from "@mastra/mcp";
import type { AnyMastraTool } from "@nest-boot/mastra";

/** SDK server options with Nest-injected instances indexed by their own IDs. */
export interface MastraMcpModuleOptions extends Omit<
  MCPServerConfig,
  "tools" | "agents" | "workflows"
> {
  tools: DynamicArgument<readonly AnyMastraTool[]>;
  agents?: DynamicArgument<readonly Agent[]>;
  workflows?: DynamicArgument<readonly Workflow[]>;
}
