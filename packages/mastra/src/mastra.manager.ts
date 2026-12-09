import { Agent as MastraAgent } from "@mastra/core/agent";
import { Mastra } from "@mastra/core/mastra";
import {
  type AnyWorkflow,
  Workflow as MastraWorkflow,
} from "@mastra/core/workflows";
import {
  Injectable,
  Logger,
  type OnApplicationShutdown,
  type OnModuleInit,
} from "@nestjs/common";
import { DiscoveryService } from "@nestjs/core";
import type { InstanceWrapper } from "@nestjs/core/injector/instance-wrapper.js";

import { concealToolInstanceDependencies } from "./utils/conceal-tool-instance-dependencies.util.js";
import { isMastraToolInstance } from "./utils/is-mastra-tool-instance.util.js";
import { wrapAgentDiscovery } from "./utils/wrap-agent-discovery.util.js";

/**
 * Discovers singleton NestJS providers extending Mastra `Tool` (`BaseTool`),
 * `Agent` (`BaseAgent`), and `Workflow` (`BaseWorkflow`) across all loaded modules,
 * registers them into the shared `Mastra` instance, and enables `@MastraAuthorize(...)` discovery
 * filtering on registered agents.
 */
@Injectable()
export class MastraManager implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(MastraManager.name);
  private restoreMastraRegistrationHooks?: () => void;
  private shutDown = false;

  constructor(
    private readonly discoveryService: DiscoveryService,
    private readonly mastra: Mastra,
  ) {}

  /**
   * Scans NestJS providers and registers all discovered singleton Mastra tools, agents, and workflows.
   */
  onModuleInit(): void {
    if (this.restoreMastraRegistrationHooks || this.shutDown) {
      return;
    }

    const providers = this.discoveryService.getProviders();
    // Keep the original registration keys for collision checks and startup rollback.
    const tools = { ...this.mastra.listTools() };
    const agents = { ...this.mastra.listAgents() };
    const workflows = { ...this.mastra.listWorkflows() };

    const restoreRegistration = this.installMastraRegistrationHooks();
    try {
      for (const tool of Object.values(tools)) {
        concealToolInstanceDependencies(tool);
      }
      for (const agent of Object.values(agents)) {
        if (agent instanceof MastraAgent) {
          wrapAgentDiscovery(agent);
        }
      }

      this.registerProviders(
        providers,
        "Tool",
        isMastraToolInstance,
        tools,
        this.mastra.addTool.bind(this.mastra),
      );
      this.registerProviders(
        providers,
        "Agent",
        (item): item is MastraAgent => item instanceof MastraAgent,
        agents,
        this.mastra.addAgent.bind(this.mastra),
      );
      this.registerProviders(
        providers,
        "Workflow",
        (item): item is AnyWorkflow => item instanceof MastraWorkflow,
        workflows,
        this.mastra.addWorkflow.bind(this.mastra),
      );

      this.restoreMastraRegistrationHooks = restoreRegistration;
    } catch (error) {
      restoreRegistration();
      for (const key of Object.keys(this.mastra.listTools() ?? {})) {
        if (!Object.hasOwn(tools, key)) {
          this.mastra.removeTool(key);
        }
      }
      for (const key of Object.keys(this.mastra.listAgents())) {
        if (!Object.hasOwn(agents, key)) {
          this.mastra.removeAgent(key);
        }
      }
      for (const key of Object.keys(this.mastra.listWorkflows())) {
        if (!Object.hasOwn(workflows, key)) {
          this.mastra.removeWorkflow(key);
        }
      }
      throw error;
    }
  }

  private registerProviders<T extends { id: string }>(
    providers: InstanceWrapper[],
    kind: "Tool" | "Agent" | "Workflow",
    matches: (candidate: unknown) => candidate is T,
    configured: Record<string, { id: string }>,
    add: (instance: T) => void,
  ): void {
    const role = kind.toLowerCase();
    const configuredInstances = Object.values(configured);
    const discoveredById = new Map<string, T>();
    for (const provider of providers) {
      if (provider.isAlias) {
        continue;
      }

      const instance: unknown = provider.instance;
      const target =
        !provider.metatype || provider.inject
          ? (instance?.constructor ?? provider.token)
          : provider.metatype;
      const resolved = matches(instance);
      if (
        !resolved &&
        !(typeof target === "function" && matches(target.prototype))
      ) {
        continue;
      }
      if (
        !resolved ||
        provider.isTransient ||
        !provider.isDependencyTreeStatic()
      ) {
        const name =
          typeof target === "function" ? target.name : String(provider.token);
        throw new Error(
          `${kind} "${name}" must be a singleton Mastra ${kind} provider.`,
        );
      }

      const previous =
        discoveredById.get(instance.id) ??
        configuredInstances.find(
          (item) => item.id === instance.id && item !== instance,
        );
      if (previous && previous !== instance) {
        throw new Error(
          `Mastra ${role} "${instance.id}" has multiple providers (${previous.constructor.name} and ${instance.constructor.name}). Use a unique ${role} id or reuse a single provider.`,
        );
      }
      // Mastra's registries also resolve inherited object keys such as "constructor".
      if (instance.id in configured && configured[instance.id] !== instance) {
        throw new Error(
          `Mastra ${role} "${instance.id}" (${instance.constructor.name}) collides with an existing ${role} registered under key "${instance.id}". Use a unique ${role} id or registration key.`,
        );
      }
      if (previous === instance || configuredInstances.includes(instance)) {
        continue;
      }

      add(instance);
      discoveredById.set(instance.id, instance);
      this.logger.log(
        `Registered Mastra ${role} "${instance.id}" (${instance.constructor.name})`,
      );
    }
  }

  private installMastraRegistrationHooks(): () => void {
    // eslint-disable-next-line @typescript-eslint/unbound-method -- Call both originals with their receiver and restore their exact identities.
    const { addTool, addAgent } = this.mastra;

    this.mastra.addTool = (tool, key) => {
      concealToolInstanceDependencies(tool);
      addTool.call(this.mastra, tool, key);
    };
    this.mastra.addAgent = (agent, key, options) => {
      if (agent instanceof MastraAgent) {
        wrapAgentDiscovery(agent);
      }
      addAgent.call(this.mastra, agent, key, options);
    };

    return () => {
      this.mastra.addTool = addTool;
      this.mastra.addAgent = addAgent;
    };
  }

  /**
   * Shuts down the underlying Mastra instance once when the NestJS application closes.
   */
  async onApplicationShutdown(): Promise<void> {
    if (this.shutDown) {
      return;
    }
    this.shutDown = true;
    this.restoreMastraRegistrationHooks?.();
    this.restoreMastraRegistrationHooks = undefined;
    await this.mastra.shutdown();
  }
}
