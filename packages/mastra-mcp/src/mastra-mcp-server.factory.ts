import { randomBytes, randomUUID } from "node:crypto";

import { RequestContext } from "@mastra/core/request-context";
import {
  InMemoryMCPTaskStore,
  MCPServer,
  type MCPServerConfig,
} from "@mastra/mcp";
import { createAuthorizedMastraResolver } from "@nest-boot/mastra";
import type { OnApplicationShutdown } from "@nestjs/common";

import type { MastraMcpModuleOptions } from "./interfaces/mastra-mcp-module-options.interface.js";

/**
 * Keeps task settings only for capabilities exposed to this caller.
 * @template T - SDK task configuration for one capability.
 * @param settings - Per-ID settings from server registration.
 * @param visible - Authorized instances for this request.
 * @returns Task settings for the visible subset.
 */
function visibleSettings<T>(
  settings: Record<string, T> | undefined,
  visible: object,
) {
  return (
    settings &&
    Object.fromEntries(
      Object.entries(settings).filter(([id]) => Object.hasOwn(visible, id)),
    )
  );
}

/** Builds a standalone MCP server from the current caller's authorized instances. */
export class MastraMcpServerFactory implements OnApplicationShutdown {
  private readonly taskStore?: InMemoryMCPTaskStore;
  private readonly tasks?: MCPServerConfig["tasks"];
  private readonly options;
  private readonly resolveTools;
  private readonly resolveAgents;
  private readonly resolveWorkflows;

  constructor({
    tools,
    agents,
    workflows,
    tasks,
    ...options
  }: MastraMcpModuleOptions) {
    if (tasks && !tasks.store) {
      this.taskStore = new InMemoryMCPTaskStore();
    }
    this.tasks = tasks && { ...tasks, store: tasks.store ?? this.taskStore };
    // Keep identity and continuation signatures stable across request servers.
    this.options = {
      ...options,
      id: options.id ?? randomUUID(),
      requestState: {
        ...options.requestState,
        key: options.requestState?.key ?? randomBytes(32),
      },
    };
    this.resolveTools = createAuthorizedMastraResolver(tools, "tool");
    this.resolveAgents = createAuthorizedMastraResolver(agents ?? [], "agent");
    this.resolveWorkflows = createAuthorizedMastraResolver(
      workflows ?? [],
      "workflow",
    );
  }

  /**
   * Resolves all three lists against the same request context before SDK conversion.
   * @returns A server owned by the caller, who must close it after the request.
   */
  async create(): Promise<MCPServer> {
    const requestContext = new RequestContext();
    const tools = await this.resolveTools(requestContext);
    const agents = await this.resolveAgents(requestContext);
    const workflows = await this.resolveWorkflows(requestContext);
    // Mastra rejects task settings that reference a filtered-out capability.
    const tasks = this.tasks && {
      ...this.tasks,
      tools: visibleSettings(this.tasks.tools, tools),
      agents: visibleSettings(this.tasks.agents, agents),
      workflows: visibleSettings(this.tasks.workflows, workflows),
      required: this.tasks.required?.filter(
        (name) =>
          Object.hasOwn(tools, name) ||
          (name.startsWith("ask_") && Object.hasOwn(agents, name.slice(4))) ||
          (name.startsWith("run_") && Object.hasOwn(workflows, name.slice(4))),
      ),
    };
    return new MCPServer({ ...this.options, tools, agents, workflows, tasks });
  }

  /** Only the factory-owned store lives until shutdown. External stores keep their own lifecycle. */
  onApplicationShutdown(): void {
    this.taskStore?.close();
  }
}
