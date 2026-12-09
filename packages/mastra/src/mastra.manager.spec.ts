import { Agent as MastraAgent } from "@mastra/core/agent";
import { Mastra } from "@mastra/core/mastra";
import { createTool } from "@mastra/core/tools";
import type { DiscoveryService } from "@nestjs/core";
import type { InstanceWrapper } from "@nestjs/core/injector/instance-wrapper.js";
import { z } from "zod";

import { BaseAgent } from "./agents/base.agent.js";
import { MastraAuthorize } from "./decorators/mastra-authorize.decorator.js";
import { MastraManager } from "./mastra.manager.js";
import { BaseTool } from "./tools/base.tool.js";
import { BaseWorkflow } from "./workflows/base.workflow.js";

interface MockWrapperOptions {
  instance?: unknown;
  token?: unknown;
  isTransient?: boolean;
  isStatic?: boolean;
}

/**
 * Creates a lightweight NestJS `InstanceWrapper` test double for `MastraManager` unit tests.
 * @param options - Wrapper configuration
 * @returns Mocked `InstanceWrapper`
 */
function createWrapper(options: MockWrapperOptions): InstanceWrapper {
  return {
    instance: options.instance,
    token: options.token,
    isTransient: options.isTransient ?? false,
    isDependencyTreeStatic: () => options.isStatic ?? true,
  } as unknown as InstanceWrapper;
}

/**
 * Creates a `DiscoveryService` test double returning the supplied provider wrappers.
 * @param wrappers - Simulated NestJS provider wrappers
 * @returns Mocked `DiscoveryService`
 */
function createDiscovery(wrappers: InstanceWrapper[]): DiscoveryService {
  return {
    getProviders: () => wrappers,
  } as unknown as DiscoveryService;
}

@MastraAuthorize(() => false)
class EchoTool extends BaseTool({
  description: "Echoes value",
  outputSchema: z.object({ ok: z.boolean() }),
}) {
  readonly injectedDep = { secret: true };

  execute() {
    return Promise.resolve({ ok: true });
  }
}

class HelperAgent extends BaseAgent({
  name: "Helper Agent",
}) {
  constructor() {
    super({
      instructions: "Assist.",
      model: "openai/gpt-4o-mini",
    });
  }
}

class SampleWorkflow extends BaseWorkflow({
  inputSchema: z.object({ v: z.number() }),
  outputSchema: z.object({ v: z.number() }),
}) {
  constructor() {
    super();
    this.commit();
  }
}

describe("MastraManager", () => {
  it("reuses a preconfigured tool under its original registration key", () => {
    const tool = new EchoTool();
    const mastra = new Mastra({ tools: { existing: tool } });
    const manager = new MastraManager(
      createDiscovery([createWrapper({ instance: tool })]),
      mastra,
    );

    manager.onModuleInit();
    expect(Object.keys(mastra.listTools() ?? {})).toEqual(["existing"]);
    expect(mastra.getToolById(tool.id)).toBe(tool);
    expect(Object.keys(tool)).not.toContain("injectedDep");
  });

  it("rejects tool collisions by intrinsic id and registration key", () => {
    const tool = new EchoTool();
    const provider = createWrapper({ instance: tool });
    const otherTool = createTool({ id: "other", description: "Other tool" });
    for (const [tools, message] of [
      [{ alias: new EchoTool() }, /tool "echo" has multiple providers/],
      [
        { first: new EchoTool(), second: tool },
        /tool "echo" has multiple providers/,
      ],
      [
        { echo: otherTool },
        /collides with an existing tool registered under key "echo"/,
      ],
    ] as const) {
      const manager = new MastraManager(
        createDiscovery([provider]),
        new Mastra({ tools }),
      );
      expect(() => {
        manager.onModuleInit();
      }).toThrow(message);
    }
  });

  it("rejects a provider id reserved by Mastra's object registry", () => {
    class ConstructorTool extends EchoTool {}
    const mastra = new Mastra();
    const manager = new MastraManager(
      createDiscovery([createWrapper({ instance: new ConstructorTool() })]),
      mastra,
    );

    expect(() => {
      manager.onModuleInit();
    }).toThrow(
      /collides with an existing tool registered under key "constructor"/,
    );
  });

  it("preserves a configured workflow when its registration key collides with a provider id", () => {
    class ExistingWorkflow extends SampleWorkflow {}
    const existing = new ExistingWorkflow();
    const mastra = new Mastra({ workflows: { sample: existing } });
    const manager = new MastraManager(
      createDiscovery([createWrapper({ instance: new SampleWorkflow() })]),
      mastra,
    );

    expect(() => {
      manager.onModuleInit();
    }).toThrow(
      /collides with an existing workflow registered under key "sample"/,
    );
    expect(mastra.getWorkflow("sample")).toBe(existing);
  });

  it("rejects unresolved scoped tokens and transient instances", () => {
    const unresolvedTool = createWrapper({ token: EchoTool, isStatic: false });
    const transientAgent = createWrapper({
      instance: new HelperAgent(),
      isTransient: true,
    });
    for (const [provider, message] of [
      [unresolvedTool, /Tool "EchoTool" must be a singleton/],
      [transientAgent, /Agent "HelperAgent" must be a singleton/],
    ] as const) {
      const manager = new MastraManager(
        createDiscovery([provider]),
        new Mastra(),
      );
      expect(() => {
        manager.onModuleInit();
      }).toThrow(message);
    }
  });

  it("rolls back only newly registered providers and retries after a workflow id conflict", () => {
    const configured = createTool({
      id: "configured",
      description: "Configured tool",
    });
    const mastra: Mastra = new Mastra({ tools: { alias: configured } });
    const tool = new EchoTool();
    const agent = new HelperAgent();
    const workflow = new SampleWorkflow();
    const providers = [
      createWrapper({ instance: tool }),
      createWrapper({ instance: agent }),
      createWrapper({ instance: workflow }),
      createWrapper({ instance: new SampleWorkflow() }),
    ];
    const manager = new MastraManager(createDiscovery(providers), mastra);

    expect(() => {
      manager.onModuleInit();
    }).toThrow(/workflow "sample" has multiple providers/);
    expect(mastra.listTools()).toEqual({ alias: configured });
    expect(mastra.listAgents()).toEqual({});
    expect(mastra.listWorkflows()).toEqual({});

    providers.pop();
    manager.onModuleInit();
    expect(mastra.getToolById(tool.id)).toBe(tool);
    expect(mastra.getAgent(agent.id)).toBe(agent);
    expect(mastra.getWorkflow(workflow.id)).toBe(workflow);
  });

  it("filters tools on runtime agents, conceals injected dependencies, and restores registration on shutdown", async () => {
    const mastra = new Mastra();
    const { addTool, addAgent } = mastra;
    const shutdown = vi.spyOn(mastra, "shutdown").mockResolvedValue(undefined);
    const manager = new MastraManager(createDiscovery([]), mastra);
    manager.onModuleInit();
    manager.onModuleInit();

    const tool = new EchoTool();
    mastra.addTool(tool);
    expect(Object.keys(tool)).not.toContain("injectedDep");
    const agent = new MastraAgent({
      id: "runtime",
      name: "Runtime Agent",
      instructions: "Assist.",
      model: "openai/gpt-4o-mini",
      tools: { echo: tool },
    });
    mastra.addAgent(agent);
    expect(await agent.listTools()).toEqual({});

    await manager.onApplicationShutdown();
    await manager.onApplicationShutdown();
    expect(mastra.addTool).toBe(addTool);
    expect(mastra.addAgent).toBe(addAgent);
    expect(shutdown).toHaveBeenCalledOnce();
  });
});
