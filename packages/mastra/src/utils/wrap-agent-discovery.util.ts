import { Agent as MastraAgent } from "@mastra/core/agent";

import { SOURCE_PRIMITIVE } from "../constants/agent-discovery.constants.js";
import type { DiscoveryWrappedPrimitive } from "../interfaces/discovery-wrapped-primitive.interface.js";
import { concealToolInstanceDependencies } from "./conceal-tool-instance-dependencies.util.js";
import { filterAuthorizedRecord } from "./filter-authorized-record.util.js";
import { filterDefaultOptionsCapabilities } from "./filter-default-options-capabilities.util.js";
import { filterToolsetsMap } from "./filter-toolsets-map.util.js";
import { installLockedMethodWrapper } from "./install-locked-method-wrapper.util.js";
import { isPromiseLike } from "./is-promise-like.util.js";
import { wrapDiscoveryMethod } from "./wrap-discovery-method.util.js";
import { wrapExecutionToolFieldMethod } from "./wrap-execution-tool-field-method.util.js";

const WRAPPED_AGENT_FORK = Symbol("nest-mastra-wrapped-agent-fork");

/**
 * Wraps an `Agent` instance's capability discovery surfaces (`listTools`, `listAgents`,
 * `listWorkflows`, per-call `listToolsets` / `listClientTools`, `getDefaultOptions`,
 * and internal `__fork()` clones) so any `@PreAuthorize(...)`-restricted tools, sub-agents,
 * or workflows unauthorized in the current `RequestContext` are hidden from the agent.
 * Stateless across containers: all authorization state is read per-call from `RequestContext`.
 * @param agent - Target Mastra agent instance
 */
export function wrapAgentDiscovery(agent: MastraAgent): void {
  wrapDiscoveryMethod(agent, "listTools", concealToolInstanceDependencies);
  wrapDiscoveryMethod(agent, "listAgents", (subAgent) => {
    if (subAgent instanceof MastraAgent) {
      wrapAgentDiscovery(subAgent);
    }
  });
  wrapDiscoveryMethod(agent, "listWorkflows");
  wrapExecutionToolFieldMethod(
    agent,
    "listToolsets",
    "toolsets",
    filterToolsetsMap,
  );
  wrapExecutionToolFieldMethod(
    agent,
    "listClientTools",
    "clientTools",
    (clientTools, options) =>
      filterAuthorizedRecord(
        clientTools,
        options,
        concealToolInstanceDependencies,
      ),
  );
  installLockedMethodWrapper(agent, "getDefaultOptions", (currentMethod) => {
    return function (this: MastraAgent, ...args: unknown[]) {
      const raw = currentMethod.apply(this, args);
      if (isPromiseLike(raw)) {
        return Promise.resolve(raw).then((resolved) =>
          filterDefaultOptionsCapabilities(resolved, args[0]),
        );
      }
      return filterDefaultOptionsCapabilities(raw, args[0]);
    };
  });

  const currentFork = Reflect.get(agent, "__fork") as
    | ((() => MastraAgent) & { [WRAPPED_AGENT_FORK]?: true })
    | undefined;
  if (typeof currentFork === "function" && !currentFork[WRAPPED_AGENT_FORK]) {
    const wrappedFork = function (
      this: MastraAgent & DiscoveryWrappedPrimitive,
      ...args: unknown[]
    ): MastraAgent {
      const forked = Reflect.apply(currentFork, this, args) as MastraAgent &
        DiscoveryWrappedPrimitive;
      Object.defineProperty(forked, SOURCE_PRIMITIVE, {
        value: this[SOURCE_PRIMITIVE] ?? this,
        configurable: false,
        enumerable: false,
        writable: false,
      });
      wrapAgentDiscovery(forked);
      return forked;
    } as (() => MastraAgent) & { [WRAPPED_AGENT_FORK]?: true };

    Object.defineProperty(wrappedFork, WRAPPED_AGENT_FORK, {
      value: true,
      enumerable: false,
    });

    Object.defineProperty(agent, "__fork", {
      value: wrappedFork,
      configurable: false,
      enumerable: false,
      writable: false,
    });
  }
}
