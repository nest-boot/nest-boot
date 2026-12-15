import { Agent } from "@mastra/core/agent";
import { Mastra } from "@mastra/core/mastra";
import { InMemoryMCPTaskStore } from "@mastra/mcp";
import * as auth from "@nest-boot/auth";
import {
  BaseTool,
  BaseWorkflow,
  MastraAuthorize,
  MastraModule,
  type ToolContext,
} from "@nest-boot/mastra";
import { RequestContext } from "@nest-boot/request-context";
import { Injectable, Module, SetMetadata } from "@nestjs/common";
import { DiscoveryModule, DiscoveryService } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import type { NextFunction, Request, Response } from "express";
import { z } from "zod";

import { MastraMcpController } from "../../src/controllers/mastra-mcp.controller.js";
import { MastraMcpModule, MastraMcpServerFactory } from "../../src/index.js";

@Injectable()
class ServerConsumer {
  constructor(readonly mastraMcpServerFactory: MastraMcpServerFactory) {}
}

@Module({ imports: [MastraMcpModule], providers: [ServerConsumer] })
class FeatureModule {}

@Module({})
class MockAuthModule {}

class Article {}

@MastraAuthorize("read", Article)
class ReadArticleTool extends BaseTool({
  description: "Read an article",
  inputSchema: z.object({}),
}) {
  calls = 0;
  readonly onAuth = vi.fn();

  execute(_input: unknown, context?: Partial<ToolContext<ReadArticleTool>>) {
    this.calls++;
    this.onAuth(context?.mcp?.extra.authInfo);
    return Promise.resolve({ article: "visible" });
  }
}

class PlainTool extends BaseTool({ description: "No authorization rules" }) {
  execute() {
    return Promise.resolve({});
  }
}

@MastraAuthorize("read", Article)
class InternalTool extends BaseTool({ description: "Internal only" }) {
  execute() {
    return Promise.resolve({});
  }
}

@Module({
  providers: [ReadArticleTool, PlainTool, InternalTool],
  exports: [ReadArticleTool, PlainTool],
})
class ArticleModule {}

@MastraAuthorize("read", Article)
class ArticleAgent extends Agent {
  constructor() {
    super({
      id: "writer",
      name: "Writer",
      description: "Read articles",
      instructions: "Read articles",
      model: "openai/gpt-4o-mini",
    });
  }
}

@MastraAuthorize("read", Article)
class ArticleWorkflow extends BaseWorkflow({
  description: "Process articles",
  inputSchema: z.object({}),
  outputSchema: z.object({}),
}) {}

describe("Standalone workspace MCP", () => {
  /**
   * Sets the verified identity and article permission for the current request.
   * @param workspace - Active workspace ID.
   * @param key - Authenticated API key ID.
   * @param canRead - Whether the caller can read articles.
   * @param member - Verified member ID, or null for a system key.
   */
  function setCaller(
    workspace: string,
    key: string,
    canRead: boolean,
    member: string | null = "member",
  ) {
    RequestContext.set(auth.Workspace, {
      id: workspace,
      name: "Docs",
      slug: "docs",
    } as auth.Workspace);
    if (member) {
      RequestContext.set(auth.User, {
        id: "user",
        name: "Sam",
        email: "private@example.org",
      } as auth.User);
      RequestContext.set(auth.WorkspaceMember, {
        id: member,
        name: "Sam",
        type: "USER",
      } as auth.WorkspaceMember);
    }
    RequestContext.set(auth.ApiKey, {
      id: key,
      ownerType: member ? "user" : "system_account",
      permissions: ["read"],
    } as auth.ApiKey);
    RequestContext.set(
      auth.AuthAbility,
      new auth.AuthAbility(
        canRead ? [{ action: "read", subject: Article }] : [],
      ),
    );
  }

  beforeEach(() => {
    vi.spyOn(auth.AuthModule, "forFeature").mockReturnValue({
      module: MockAuthModule,
    });
    vi.stubEnv("DATABASE_URL", undefined);
    vi.stubEnv("MASTRA_DATABASE_URL", undefined);
    vi.stubEnv("MASTRA_CLICKHOUSE_URL", undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("shares the factory through a static import without mounting a route", async () => {
    const ref = await Test.createTestingModule({
      imports: [FeatureModule],
    }).compile();
    const app = ref.createNestApplication();
    try {
      await app.listen(0, "127.0.0.1");
      expect(app.get(ServerConsumer).mastraMcpServerFactory).toBe(
        app.get(MastraMcpServerFactory),
      );
      const result = await fetch((await app.getUrl()) + "/mcp", {
        method: "POST",
      });
      expect(result.status).toBe(404);
    } finally {
      await app.close();
    }
  });

  it("mounts one dynamically decorated controller alongside static imports", async () => {
    const marker = Symbol("workspace");
    const selectTools = vi.fn(() => []);
    const ref = await Test.createTestingModule({
      imports: [
        FeatureModule,
        DiscoveryModule,
        MastraMcpModule.forRoot({
          name: "Articles",
          version: "2.0.0",
          tools: selectTools,
          path: "workspace/tools",
          decorators: [SetMetadata(marker, true)],
        }),
      ],
    }).compile();
    const app = ref.createNestApplication();
    app.use((_req: Request, _res: Response, next: NextFunction) =>
      RequestContext.run(
        async () => {
          next();
        },
        { type: "http" },
      ),
    );
    try {
      await app.listen(0, "127.0.0.1");
      const create = vi.spyOn(app.get(MastraMcpServerFactory), "create");
      const controllers = app
        .get(DiscoveryService)
        .getControllers()
        .filter(({ instance }) => instance instanceof MastraMcpController);
      expect(controllers).toHaveLength(1);
      expect(auth.AuthModule.forFeature).toHaveBeenCalledExactlyOnceWith({
        oauthProvider: { resources: ["/workspace/tools"] },
      });
      expect(
        Reflect.getMetadata(marker, controllers[0].instance.constructor),
      ).toBe(true);
      expect(Reflect.hasMetadata(marker, MastraMcpController)).toBe(false);
      const url = await app.getUrl();
      expect((await fetch(url + "/mcp", { method: "POST" })).status).toBe(404);
      expect(
        (await fetch(url + "/workspace/tools", { method: "POST" })).status,
      ).toBe(403);
      expect(create).not.toHaveBeenCalled();
      expect(selectTools).not.toHaveBeenCalled();
    } finally {
      await app.close();
    }
  });

  it("uses instance IDs and caller permissions for concurrent lists and direct calls", async () => {
    const agent = new ArticleAgent();
    const workflow = new ArticleWorkflow();
    let enabled = true;
    const ref = await Test.createTestingModule({
      imports: [
        MastraModule.forRoot(),
        MastraMcpModule.forRootAsync({
          imports: [ArticleModule],
          inject: [ReadArticleTool, PlainTool],
          useFactory: (read: ReadArticleTool, plain: PlainTool) => ({
            name: "Articles",
            version: "2.0.0",
            legacy: "stateless",
            tools: () => (enabled ? [read, plain] : []),
            agents: [agent],
            workflows: () => Promise.resolve([workflow]),
          }),
        }),
        FeatureModule,
      ],
    }).compile();
    const app = ref.createNestApplication();
    const factory = app.get(MastraMcpServerFactory);
    expect(app.get(ServerConsumer).mastraMcpServerFactory).toBe(factory);
    app.setGlobalPrefix("api");
    app.use((req: Request, _res: Response, next: NextFunction) =>
      RequestContext.run(
        () => {
          const canRead = req.headers["x-reader"] === "yes";
          setCaller("workspace", canRead ? "reader" : "viewer", canRead);
          next();
        },
        { type: "http" },
      ),
    );
    try {
      await app.listen(0, "127.0.0.1");
      const url = await app.getUrl();
      const rpc = async (
        reader: boolean,
        name?: string,
        bearer = "private-key",
      ) => {
        const response = await fetch(url + "/api/mcp", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            accept: "application/json, text/event-stream",
            "x-reader": reader ? "yes" : "no",
            authorization: "Bearer " + bearer,
          },
          body: JSON.stringify({
            jsonrpc: "2.0",
            id: 1,
            method: name ? "tools/call" : "tools/list",
            params: name ? { name, arguments: {} } : {},
          }),
        });
        const body = await response.text();
        expect(response.status, body).toBe(200);
        return body;
      };

      const mastra = app.get(Mastra);
      expect(mastra.listTools()?.read_article).toBe(app.get(ReadArticleTool));
      expect(mastra.listTools()?.internal).toBe(app.get(InternalTool));
      expect(mastra.getServer()?.mcp).toBeUndefined();
      const [allowed, denied] = await Promise.all([rpc(true), rpc(false)]);
      expect(allowed).toContain('"name":"read_article"');
      expect(allowed).toContain('"name":"ask_writer"');
      expect(allowed).toContain('"name":"run_article"');
      expect(allowed).not.toMatch(
        /"name":"(plain|internal|tool_read_article)"/,
      );
      expect(denied).toContain('"tools":[]');
      const [result, ...errors] = await Promise.all([
        rpc(true, "read_article"),
        rpc(false, "read_article"),
        rpc(false, "ask_writer"),
        rpc(false, "run_article"),
        rpc(true, "internal"),
        rpc(true, "plain"),
        rpc(true, "tool_read_article"),
      ]);
      expect(result).toContain("visible");
      expect(app.get(ReadArticleTool).calls).toBe(1);
      for (const error of errors) {
        expect(error).toContain("Unknown tool");
      }
      const { onAuth } = app.get(ReadArticleTool);
      expect(onAuth).toHaveBeenCalledWith(
        expect.objectContaining({
          token: "",
          extra: { sub: "member" },
        }),
      );
      vi.spyOn(auth, "getCurrentAccessCredential").mockReturnValueOnce({
        clientId: "client",
        memberId: "member",
        ownerType: "workspace_member",
        permissions: ["read"],
      });
      const delegated = await rpc(true, "read_article", "test.access.token");
      expect(delegated).toContain("visible");
      expect(delegated).not.toContain("test.access.token");
      expect(onAuth).toHaveBeenLastCalledWith(
        expect.objectContaining({
          clientId: "client",
          extra: { sub: "member" },
          token: "test.access.token",
        }),
      );

      enabled = false;
      expect(await rpc(true, "read_article")).toContain("Unknown tool");
      expect(app.get(ReadArticleTool).calls).toBe(2);
      expect((await fetch(url + "/api/mastra/tools")).status).toBe(404);
    } finally {
      await app.close();
    }
  });

  it.each(["oauth", "member key", "system key"])(
    "isolates tasks by client and subject for %s",
    async (kind) => {
      const createTask = vi.spyOn(InMemoryMCPTaskStore.prototype, "create");
      const read = new ReadArticleTool();
      const ref = await Test.createTestingModule({
        imports: [
          MastraMcpModule.forRoot({
            name: "Articles",
            version: "2.0.0",
            tools: [read, new PlainTool()],
            tasks: {
              tools: { read_article: "always", plain: "always" },
              required: ["plain"],
            },
          }),
        ],
      }).compile();
      const app = ref.createNestApplication();
      let workspace = "one";
      let client = "reader";
      let member = "member-one";
      if (kind === "oauth") {
        vi.spyOn(auth, "getCurrentAccessCredential").mockImplementation(() => ({
          ownerType: "workspace_member",
          clientId: client,
          memberId: member,
          permissions: ["read"],
        }));
      }
      app.use((_req: Request, _res: Response, next: NextFunction) =>
        RequestContext.run(
          () => {
            setCaller(
              workspace,
              client,
              true,
              kind === "system key" ? null : member,
            );
            if (kind === "oauth") {
              RequestContext.delete(auth.ApiKey);
            }
            next();
          },
          { type: "http" },
        ),
      );
      try {
        await app.listen(0, "127.0.0.1");
        const url = await app.getUrl();
        const rpc = async (taskId?: string) => {
          const method = taskId ? "tasks/get" : "tools/call";
          const version = "2026-07-28";
          const response = await fetch(url + "/mcp", {
            method: "POST",
            headers: {
              "content-type": "application/json",
              accept: "application/json, text/event-stream",
              authorization:
                kind === "oauth"
                  ? "Bearer test.access.token"
                  : "Bearer private-key",
              "mcp-protocol-version": version,
              "mcp-method": method,
              "mcp-name": taskId ?? "read_article",
            },
            body: JSON.stringify({
              jsonrpc: "2.0",
              id: 1,
              method,
              params: {
                ...(taskId
                  ? { taskId }
                  : { name: "read_article", arguments: {} }),
                _meta: {
                  "io.modelcontextprotocol/protocolVersion": version,
                  "io.modelcontextprotocol/clientCapabilities": {
                    extensions: { "io.modelcontextprotocol/tasks": {} },
                  },
                },
              },
            }),
          });
          return await response.text();
        };
        const created = await rpc();
        const id = /"taskId":"([^"]+)"/.exec(created)?.[1];
        expect(id, created).toBeTruthy();
        await expect.poll(() => rpc(id)).toContain("visible");
        const saved = createTask.mock.calls[0]?.[0].context;
        expect(saved).toHaveProperty("requestContext.authInfo.extra", {
          sub: kind === "system key" ? workspace : member,
        });
        expect(saved).not.toHaveProperty("requestContext.authInfo.token");
        expect(JSON.stringify(saved)).not.toMatch(
          /test\.access\.token|private-key|private@example/,
        );
        if (kind !== "system key") {
          member = "member-two";
        } else {
          workspace = "two";
        }
        expect(await rpc(id)).toContain("Task not found");
        workspace = "one";
        member = "member-one";
        client = "other-reader";
        expect(await rpc(id)).toContain("Task not found");
      } finally {
        await app.close();
      }
    },
  );
});
