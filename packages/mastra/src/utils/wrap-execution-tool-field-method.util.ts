import { Agent as MastraAgent } from "@mastra/core/agent";

import { installLockedMethodWrapper } from "./install-locked-method-wrapper.util.js";

/**
 * Wraps an internal `Agent` execution tool-conversion method (`listToolsets` or
 * `listClientTools`) so per-call `toolsets` and `clientTools` passed into `generate()`
 * or `stream()` apply the same `@MastraAuthorize(...)` discovery filtering as `listTools()`.
 * @param agent - Target Mastra agent instance
 * @param methodName - Internal `Agent` method name (`"listToolsets"` or `"listClientTools"`)
 * @param fieldName - Parameter property holding the tools input (`"toolsets"` or `"clientTools"`)
 * @param filterField - Filter applied to `params[fieldName]` prior to conversion
 */
export function wrapExecutionToolFieldMethod(
  agent: MastraAgent,
  methodName: "listToolsets" | "listClientTools",
  fieldName: "toolsets" | "clientTools",
  filterField: (value: Record<string, unknown>, options: unknown) => unknown,
): void {
  installLockedMethodWrapper(agent, methodName, (currentMethod) => {
    return async function (this: MastraAgent, ...args: unknown[]) {
      const params = args[0];
      if (typeof params === "object" && params !== null) {
        const record = params as Record<string, unknown>;
        const fieldValue = record[fieldName];
        if (typeof fieldValue === "object" && fieldValue !== null) {
          const filteredValue = await filterField(
            fieldValue as Record<string, unknown>,
            { requestContext: record.requestContext },
          );
          return await currentMethod.call(
            this,
            { ...record, [fieldName]: filteredValue },
            ...args.slice(1),
          );
        }
      }
      return await currentMethod.apply(this, args);
    };
  });
}
