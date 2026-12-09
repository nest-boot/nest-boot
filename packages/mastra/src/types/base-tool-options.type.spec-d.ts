import type { Tool } from "@mastra/core/tools";
import { expectTypeOf } from "vitest";
import { z } from "zod";

import { BaseTool } from "../tools/base.tool.js";
import type { ToolContext } from "./tool-context.type.js";
import type { ToolInput } from "./tool-input.type.js";
import type { ToolOutput } from "./tool-output.type.js";
import type { ToolRequestContext } from "./tool-request-context.type.js";
import type { ToolResume } from "./tool-resume.type.js";
import type { ToolSuspend } from "./tool-suspend.type.js";

/**
 * Compile-time schema extraction contracts for `BaseTool` and Mastra `Tool`.
 * @param dynamicId - Non-literal string used to verify compile-time rejection
 */
export function verifyToolTypeInference(dynamicId: string): void {
  const inputSchema = z.object({ query: z.string() });
  const outputSchema = z.object({ count: z.number() });
  const suspendSchema = z.object({ reason: z.string() });
  const resumeSchema = z.object({ approved: z.boolean() });
  const requestContextSchema = z.object({ tenantId: z.string() });

  class SearchTool extends BaseTool({
    id: "search_docs",
    description: "Search documents",
    inputSchema,
    outputSchema,
    suspendSchema,
    resumeSchema,
    requestContextSchema,
  }) {
    execute(input: ToolInput<SearchTool>, context?: ToolContext<SearchTool>) {
      expectTypeOf(context?.requestContext.get("tenantId")).toEqualTypeOf<
        string | undefined
      >();
      return Promise.resolve({ count: input.query.length });
    }
  }

  class InvalidCamelCaseTool extends BaseTool({
    // @ts-expect-error camelCase tool ids must be rejected by SnakeCaseIdentifier
    id: "searchDocs",
    description: "Invalid camelCase id",
  }) {
    execute() {
      return Promise.resolve({});
    }
  }

  class InvalidKebabCaseTool extends BaseTool({
    // @ts-expect-error kebab-case tool ids must be rejected by SnakeCaseIdentifier
    id: "search-docs",
    description: "Invalid kebab-case id",
  }) {
    execute() {
      return Promise.resolve({});
    }
  }

  class InvalidDynamicIdTool extends BaseTool({
    // @ts-expect-error non-literal string tool ids must be rejected by SnakeCaseIdentifier
    id: dynamicId,
    description: "Invalid dynamic string id",
  }) {
    execute() {
      return Promise.resolve({});
    }
  }

  expectTypeOf<ToolOutput<InvalidCamelCaseTool>>().toBeUnknown();
  expectTypeOf<ToolOutput<InvalidKebabCaseTool>>().toBeUnknown();
  expectTypeOf<ToolOutput<InvalidDynamicIdTool>>().toBeUnknown();

  expectTypeOf<ToolInput<SearchTool>>().toEqualTypeOf<
    z.infer<typeof inputSchema>
  >();
  expectTypeOf<ToolOutput<SearchTool>>().toEqualTypeOf<
    z.infer<typeof outputSchema>
  >();
  expectTypeOf<ToolSuspend<SearchTool>>().toEqualTypeOf<
    z.infer<typeof suspendSchema>
  >();
  expectTypeOf<ToolResume<SearchTool>>().toEqualTypeOf<
    z.infer<typeof resumeSchema>
  >();
  expectTypeOf<ToolRequestContext<SearchTool>>().toEqualTypeOf<
    z.infer<typeof requestContextSchema>
  >();
  expectTypeOf<
    ToolInput<Tool<{ query: string }, { count: number }>>
  >().toEqualTypeOf<{ query: string }>();
  expectTypeOf<
    ToolOutput<Tool<{ query: string }, { count: number }>>
  >().toEqualTypeOf<{ count: number }>();
  expectTypeOf<ToolInput<Tool>>().toBeUnknown();
  expectTypeOf<ToolSuspend<Tool>>().toBeUnknown();
  expectTypeOf<ToolRequestContext<Tool>>().toBeUnknown();
  expectTypeOf<
    ToolRequestContext<
      Tool<
        unknown,
        unknown,
        unknown,
        unknown,
        any,
        string,
        { tenantId: string }
      >
    >
  >().toEqualTypeOf<{ tenantId: string }>();
}
