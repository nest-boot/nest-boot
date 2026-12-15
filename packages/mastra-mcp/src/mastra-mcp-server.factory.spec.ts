import type { RequestContext } from "@mastra/core/request-context";
import { MCPServer } from "@mastra/mcp";
import { BaseTool } from "@nest-boot/mastra";

import { MastraMcpServerFactory } from "./mastra-mcp-server.factory.js";

describe("MastraMcpServerFactory", () => {
  const options = { name: "Articles", version: "2.0.0" };

  it("creates independent servers and shares one callback context within each request", async () => {
    const contexts = new Set<RequestContext>();
    const factory = new MastraMcpServerFactory({
      ...options,
      tools: ({ requestContext }) => {
        contexts.add(requestContext);
        return [];
      },
      agents: ({ requestContext }) => {
        expect(contexts.has(requestContext)).toBe(true);
        return [];
      },
      workflows: ({ requestContext }) => {
        expect(contexts.has(requestContext)).toBe(true);
        return Promise.resolve([]);
      },
    });
    expect(contexts.size).toBe(0);
    const [first, second] = await Promise.all([
      factory.create(),
      factory.create(),
    ]);
    try {
      expect(first).toBeInstanceOf(MCPServer);
      expect(second).not.toBe(first);
      expect(second).toMatchObject({ ...options, id: first.id });
      expect(contexts.size).toBe(2);
    } finally {
      await Promise.all([first.close(), second.close()]);
    }
  });

  it("rejects duplicate IDs when a static or dynamic list is resolved", async () => {
    class ReadTool extends BaseTool({ description: "Read" }) {
      execute() {
        return Promise.resolve({});
      }
    }
    const tools = [new ReadTool(), new ReadTool()];
    const duplicate = 'Duplicate Mastra tool id "read"';
    expect(() => new MastraMcpServerFactory({ ...options, tools })).toThrow(
      duplicate,
    );
    const factory = new MastraMcpServerFactory({
      ...options,
      tools: () => tools,
    });
    await expect(factory.create()).rejects.toThrow(duplicate);
  });
});
