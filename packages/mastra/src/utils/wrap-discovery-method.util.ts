import { Agent as MastraAgent } from "@mastra/core/agent";

import { filterAuthorizedRecord } from "./filter-authorized-record.util.js";
import { installLockedMethodWrapper } from "./install-locked-method-wrapper.util.js";
import { isPromiseLike } from "./is-promise-like.util.js";

/**
 * Wraps a discovery method (`listTools`, `listAgents`, or `listWorkflows`) on an
 * `Agent` instance idempotently so unauthorized `@PreAuthorize(...)` entries are filtered out.
 * @param agent - Target Mastra agent instance
 * @param methodName - Discovery method name on `MastraAgent`
 * @param onAuthorizedEntry - Optional hook invoked for each authorized primitive
 */
export function wrapDiscoveryMethod(
  agent: MastraAgent,
  methodName: "listTools" | "listAgents" | "listWorkflows",
  onAuthorizedEntry?: (value: unknown) => void,
): void {
  installLockedMethodWrapper(agent, methodName, (currentMethod) => {
    return function (this: MastraAgent, ...args: unknown[]) {
      const raw = currentMethod.apply(this, args);
      if (isPromiseLike(raw)) {
        return Promise.resolve(raw).then((resolved) =>
          filterAuthorizedRecord(resolved, args[0], onAuthorizedEntry),
        );
      }
      return filterAuthorizedRecord(raw, args[0], onAuthorizedEntry);
    };
  });
}
