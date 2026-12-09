import { Agent as MastraAgent } from "@mastra/core/agent";
import { RequestContext as MastraRequestContext } from "@mastra/core/request-context";
import { createTool } from "@mastra/core/tools";
import { type AuthAbility, PreAuthorize } from "@nest-boot/auth";
import {
  ForbiddenException,
  HttpException,
  HttpStatus,
  UnauthorizedException,
} from "@nestjs/common";
import { z } from "zod";

const authMocks = vi.hoisted(() => ({
  getAuthAbility: vi.fn<() => AuthAbility>(() => {
    throw new UnauthorizedException("Unauthenticated");
  }),
  can: vi.fn<(action: string, subject: unknown, field?: string) => boolean>(
    () => false,
  ),
}));

vi.mock("@nest-boot/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@nest-boot/auth")>();
  return {
    ...actual,
    getAuthAbility: authMocks.getAuthAbility,
  };
});

import { BaseAgent } from "../agents/base.agent.js";
import { MastraAuthorize } from "../decorators/mastra-authorize.decorator.js";
import { BaseTool } from "../tools/base.tool.js";
import { BaseWorkflow } from "../workflows/base.workflow.js";
import { concealToolInstanceDependencies } from "./conceal-tool-instance-dependencies.util.js";
import { evaluateMastraPrimitiveDiscovery } from "./evaluate-mastra-primitive-discovery.util.js";
import { isMastraToolInstance } from "./is-mastra-tool-instance.util.js";
import { wrapAgentDiscovery } from "./wrap-agent-discovery.util.js";

class Article {
  constructor(
    readonly id: string,
    readonly tenant: string,
  ) {}
}

class BillingLedger {}
class RefundOrder {}

describe("agent-discovery.util", () => {
  beforeEach(() => {
    authMocks.getAuthAbility.mockReset();
    authMocks.can.mockReset();
    authMocks.getAuthAbility.mockImplementation(() => {
      throw new UnauthorizedException("Unauthenticated");
    });
    authMocks.can.mockReturnValue(false);
  });

  const mockAbility = (): AuthAbility =>
    ({ can: authMocks.can }) as unknown as AuthAbility;

  it("identifies Mastra tools and conceals non-Mastra DI properties without touching plain functional tools", () => {
    expect(isMastraToolInstance(null)).toBe(false);
    expect(isMastraToolInstance("not-a-tool")).toBe(false);

    const functionalTool = createTool({
      id: "plain-functional",
      description: "Functional tool",
      execute: () => Promise.resolve({ ok: true }),
    });
    expect(isMastraToolInstance(functionalTool)).toBe(true);
    concealToolInstanceDependencies(null);
    concealToolInstanceDependencies(functionalTool);

    class InjectedTool extends BaseTool({
      description: "Tool with injected service",
    }) {
      readonly injectedService = { circular: true };

      execute() {
        return Promise.resolve({});
      }
    }

    const tool = new InjectedTool();
    Object.defineProperty(tool, "nonConfigurableProp", {
      value: 1,
      enumerable: true,
      configurable: false,
    });
    concealToolInstanceDependencies(tool);

    expect(Object.keys({ ...tool })).not.toContain("injectedService");
    expect(Object.keys({ ...tool })).toContain("nonConfigurableProp");
  });

  it("evaluates static, stacked, null-prototype, and sync/async predicate @MastraAuthorize requirements", async () => {
    expect(evaluateMastraPrimitiveDiscovery(null)).toBe(true);

    const nullProtoStructuralTool = Object.assign(
      Object.create(null) as object,
      {
        id: "null-proto-tool",
        description: "Null-prototype structural tool",
        execute: () => Promise.resolve({ ok: true }),
      },
    );
    expect(evaluateMastraPrimitiveDiscovery(nullProtoStructuralTool)).toBe(
      true,
    );

    // Method-level @PreAuthorize on execute() is orthogonal to discovery and does not throw during discovery.
    class MethodLevelPreAuthorizeTool extends BaseTool({
      description: "Execution-time @PreAuthorize on execute()",
    }) {
      @PreAuthorize("read", Article)
      execute() {
        return Promise.resolve({});
      }
    }
    expect(
      evaluateMastraPrimitiveDiscovery(new MethodLevelPreAuthorizeTool()),
    ).toBe(true);

    // @MastraAuthorize validates shorthand inputs and target kind.
    expect(() => MastraAuthorize("", Article)).toThrow(TypeError);
    expect(() => MastraAuthorize("read", "" as unknown as string)).toThrow(
      TypeError,
    );
    expect(() => MastraAuthorize("read", null as unknown as string)).toThrow(
      TypeError,
    );
    expect(() => {
      const decorator = MastraAuthorize("read", Article) as unknown as (
        target: unknown,
      ) => unknown;
      decorator({});
    }).toThrow(TypeError);

    const order: string[] = [];
    @MastraAuthorize(({ ability }) => {
      order.push("first");
      return ability.can("read", Article);
    })
    @MastraAuthorize("update", Article)
    class StackedMastraAuthorizeTool extends BaseTool({
      description: "Requires read + update",
    }) {
      execute() {
        return Promise.resolve({});
      }
    }

    // Unauthenticated ability -> denied without invoking predicates
    const predicateSpy = vi.fn();
    @MastraAuthorize(({ ability }, options) => {
      const tenant = String(options?.requestContext?.get("tenant") ?? "none");
      predicateSpy(tenant);
      return ability.can("read", new Article("1", tenant));
    })
    class TenantTool extends BaseTool({
      description: "Tenant predicate tool",
    }) {
      execute() {
        return Promise.resolve({});
      }
    }

    expect(evaluateMastraPrimitiveDiscovery(new TenantTool())).toBe(false);
    expect(predicateSpy).not.toHaveBeenCalled();

    // Non-401/403 ability error rethrows
    authMocks.getAuthAbility.mockImplementationOnce(() => {
      throw new Error("Ability store corrupted");
    });
    expect(() => evaluateMastraPrimitiveDiscovery(new TenantTool())).toThrow(
      "Ability store corrupted",
    );

    // Authenticated user
    authMocks.getAuthAbility.mockReturnValue(mockAbility());
    authMocks.can.mockImplementation((action, subject) => {
      if (action === "read" && subject === Article) {
        return true;
      }
      if (
        action === "read" &&
        subject instanceof Article &&
        subject.tenant === "acme"
      ) {
        return true;
      }
      return false;
    });

    expect(
      evaluateMastraPrimitiveDiscovery(new StackedMastraAuthorizeTool()),
    ).toBe(false);
    expect(order).toEqual(["first"]);

    const acmeCtx = new MastraRequestContext();
    acmeCtx.set("tenant", "acme");
    expect(
      evaluateMastraPrimitiveDiscovery(new TenantTool(), {
        requestContext: acmeCtx,
      }),
    ).toBe(true);
    expect(predicateSpy).toHaveBeenCalledWith("acme");

    @MastraAuthorize(() => {
      throw new ForbiddenException("Denied");
    })
    class SyncForbiddenTool extends BaseTool({ description: "403" }) {
      execute() {
        return Promise.resolve({});
      }
    }
    expect(evaluateMastraPrimitiveDiscovery(new SyncForbiddenTool())).toBe(
      false,
    );

    @MastraAuthorize(() => {
      throw new HttpException("Teapot", HttpStatus.I_AM_A_TEAPOT);
    })
    class SyncHttpTeapotTool extends BaseTool({ description: "418" }) {
      execute() {
        return Promise.resolve({});
      }
    }
    expect(() =>
      evaluateMastraPrimitiveDiscovery(new SyncHttpTeapotTool()),
    ).toThrow("Teapot");

    @MastraAuthorize(() => Promise.resolve(false))
    class AsyncDeniedResultTool extends BaseTool({
      description: "Async denied result",
    }) {
      execute() {
        return Promise.resolve({});
      }
    }
    expect(
      await evaluateMastraPrimitiveDiscovery(new AsyncDeniedResultTool()),
    ).toBe(false);
  });

  it("wraps listTools, sync/async listAgents, listWorkflows, listToolsets, listClientTools, getDefaultOptions, and __fork safely", async () => {
    authMocks.getAuthAbility.mockReturnValue(mockAbility());
    authMocks.can.mockImplementation(
      (action, subject) =>
        (action === "manage" && subject === BillingLedger) ||
        (action === "read" && subject instanceof Article),
    );

    class PublicTool extends BaseTool({ description: "Public" }) {
      execute() {
        return Promise.resolve({});
      }
    }

    @MastraAuthorize("create", RefundOrder)
    class RestrictedTool extends BaseTool({ description: "Restricted" }) {
      execute() {
        return Promise.resolve({});
      }
    }

    @MastraAuthorize(({ ability }) =>
      Promise.resolve(ability.can("read", new Article("a-1", "acme"))),
    )
    class AsyncAllowedTool extends BaseTool({ description: "Async allowed" }) {
      execute() {
        return Promise.resolve({});
      }
    }

    @MastraAuthorize(() =>
      Promise.reject(new HttpException("Denied 403", HttpStatus.FORBIDDEN)),
    )
    class AsyncDeniedTool extends BaseTool({ description: "Async denied" }) {
      execute() {
        return Promise.resolve({});
      }
    }

    @MastraAuthorize(() => Promise.reject(new RangeError("Async bug")))
    class AsyncBugTool extends BaseTool({ description: "Async bug" }) {
      execute() {
        return Promise.resolve({});
      }
    }

    @MastraAuthorize(() => {
      throw new TypeError("Sync bug");
    })
    class SyncBugTool extends BaseTool({ description: "Sync bug" }) {
      execute() {
        return Promise.resolve({});
      }
    }

    @MastraAuthorize("manage", BillingLedger)
    class AllowedSubAgent extends BaseAgent({
      name: "Allowed SubAgent",
    }) {
      constructor() {
        super({
          instructions: "Allowed",
          model: "openai/gpt-4o-mini",
        });
      }
    }

    @MastraAuthorize("create", RefundOrder)
    class DeniedWorkflow extends BaseWorkflow({
      inputSchema: z.object({ a: z.number() }),
      outputSchema: z.object({ a: z.number() }),
    }) {}

    const publicTool = new PublicTool();
    const restrictedTool = new RestrictedTool();
    const allowedSubAgent = new AllowedSubAgent();
    const deniedWorkflow = new DeniedWorkflow();

    const supervisor = new MastraAgent({
      id: "supervisor",
      name: "Supervisor",
      instructions: "Coordinate",
      model: "openai/gpt-4o-mini",
      tools: {
        publicTool,
        restrictedTool,
        asyncAllowed: new AsyncAllowedTool(),
        asyncDenied: new AsyncDeniedTool(),
      },
      agents: {
        allowedSubAgent,
      },
      workflows: {
        deniedWorkflow,
      },
      defaultOptions: {
        maxSteps: 2,
        toolsets: {
          extra: {
            publicTool,
            restrictedTool,
          },
        },
        clientTools: {
          publicTool,
          restrictedTool,
        },
      },
    });

    wrapAgentDiscovery(supervisor);
    // Idempotent second call
    wrapAgentDiscovery(supervisor);

    // Sync listAgents preserved
    const syncAgents = supervisor.listAgents();
    expect(syncAgents).not.toBeInstanceOf(Promise);
    expect(Object.getPrototypeOf(syncAgents)).toBeNull();
    expect(Object.keys(syncAgents)).toEqual(["allowedSubAgent"]);

    const tools = await supervisor.listTools();
    expect(Object.keys(tools)).toEqual(["publicTool", "asyncAllowed"]);
    expect(Object.keys(await supervisor.listWorkflows())).toEqual([]);

    // Default options filtered
    const resolvedDefaults = (await supervisor.getDefaultOptions()) as {
      maxSteps: number;
      toolsets: { extra: Record<string, unknown> };
      clientTools: Record<string, unknown>;
    };
    expect(resolvedDefaults.maxSteps).toBe(2);
    expect(Object.keys(resolvedDefaults.toolsets.extra)).toEqual([
      "publicTool",
    ]);
    expect(Object.keys(resolvedDefaults.clientTools)).toEqual(["publicTool"]);

    // Plain defaultOptions stays synchronous
    const plainAgent = new MastraAgent({
      id: "plain-agent",
      name: "Plain",
      instructions: "Plain",
      model: "openai/gpt-4o-mini",
      defaultOptions: { maxSteps: 4 },
    });
    wrapAgentDiscovery(plainAgent);
    expect(plainAgent.getDefaultOptions()).toEqual({ maxSteps: 4 });

    // Async defaultOptions function
    const asyncDefaultsAgent = new MastraAgent({
      id: "async-defaults-agent",
      name: "Async Defaults",
      instructions: "Async Defaults",
      model: "openai/gpt-4o-mini",
      defaultOptions: () =>
        Promise.resolve({
          toolsets: { setA: { publicTool, restrictedTool } },
        }),
    });
    wrapAgentDiscovery(asyncDefaultsAgent);
    const asyncDefaults = (await asyncDefaultsAgent.getDefaultOptions()) as {
      toolsets: { setA: Record<string, unknown> };
    };
    expect(Object.keys(asyncDefaults.toolsets.setA)).toEqual(["publicTool"]);

    // Direct listToolsets / listClientTools calls (with & without field)
    const internalAgent = supervisor as unknown as {
      listToolsets: (params: Record<string, unknown>) => Promise<object>;
      listClientTools: (params: Record<string, unknown>) => Promise<object>;
      __fork: () => MastraAgent;
    };
    const mockModel = {
      specificationVersion: "v2",
      provider: "mock",
      modelId: "mock",
    };
    expect(
      Object.keys(
        await internalAgent.listToolsets({
          toolsets: { setA: { publicTool, restrictedTool } },
          getModel: () => Promise.resolve(mockModel),
        }),
      ),
    ).toEqual(["publicTool"]);
    expect(
      Object.keys(
        await internalAgent.listToolsets({
          getModel: () => Promise.resolve(mockModel),
        }),
      ),
    ).toEqual([]);
    expect(
      Object.keys(
        await internalAgent.listClientTools({
          clientTools: { publicTool, restrictedTool },
          model: mockModel,
          getModel: () => Promise.resolve(mockModel),
        }),
      ),
    ).toEqual(["publicTool"]);

    // __fork preserves source metadata
    const forkedAllowed = (
      allowedSubAgent as unknown as { __fork: () => MastraAgent }
    ).__fork();
    expect(evaluateMastraPrimitiveDiscovery(forkedAllowed)).toBe(true);

    // Sync throw following async rejection does not trigger unhandledRejection
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown) => {
      unhandled.push(reason);
    };
    process.on("unhandledRejection", onUnhandled);
    try {
      const mixedFailureAgent = new MastraAgent({
        id: "mixed-failure",
        name: "Mixed Failure",
        instructions: "Mixed",
        model: "openai/gpt-4o-mini",
        tools: {
          firstAsync: new AsyncBugTool(),
          secondSync: new SyncBugTool(),
        },
      });
      wrapAgentDiscovery(mixedFailureAgent);
      await expect(mixedFailureAgent.listTools()).rejects.toThrow("Sync bug");
      await new Promise((resolve) => setImmediate(resolve));
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });
});
