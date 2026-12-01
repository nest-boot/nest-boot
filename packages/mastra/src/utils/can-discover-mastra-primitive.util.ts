import { evaluateMastraPrimitiveDiscovery } from "./evaluate-mastra-primitive-discovery.util.js";

/**
 * Evaluates whether a Mastra primitive (`Tool`, sub-`Agent`, or `Workflow`) is
 * discoverable by an `Agent` under `@Can(...)` metadata in the current `RequestContext`.
 * Primitives without `@Can(...)` metadata are unrestricted.
 * @param target - Candidate tool, sub-agent, or workflow
 * @param options - Discovery call options (e.g. `{ requestContext }`)
 * @returns `true` when the primitive has no `@Can` metadata or all `@Can` requirements pass
 */
export async function canDiscoverMastraPrimitive(
  target: unknown,
  options?: unknown,
): Promise<boolean> {
  return await evaluateMastraPrimitiveDiscovery(target, options);
}
