import { Agent as MastraAgent } from "@mastra/core/agent";

const WRAPPED_DISCOVERY_METHOD = Symbol("nest-mastra-wrapped-discovery-method");

interface WrappedDiscoveryFunction {
  (...args: unknown[]): unknown;
  [WRAPPED_DISCOVERY_METHOD]?: true;
}

/**
 * Installs an idempotent, non-configurable wrapper around an `Agent` method so
 * post-`super()` class fields or monkey-patches cannot strip `@MastraAuthorize(...)` filtering.
 * @param agent - Target Mastra agent instance
 * @param methodName - Property name on `MastraAgent`
 * @param buildWrapper - Factory producing the wrapped function from the original method
 */
export function installLockedMethodWrapper(
  agent: MastraAgent,
  methodName: string,
  buildWrapper: (
    currentMethod: WrappedDiscoveryFunction,
  ) => WrappedDiscoveryFunction,
): void {
  const currentMethod = Reflect.get(agent, methodName) as
    | WrappedDiscoveryFunction
    | undefined;
  if (
    typeof currentMethod !== "function" ||
    currentMethod[WRAPPED_DISCOVERY_METHOD]
  ) {
    return;
  }

  const wrapped = buildWrapper(currentMethod);

  Object.defineProperty(wrapped, WRAPPED_DISCOVERY_METHOD, {
    value: true,
    enumerable: false,
  });

  Object.defineProperty(agent, methodName, {
    value: wrapped,
    configurable: false,
    enumerable: false,
    writable: false,
  });
}
