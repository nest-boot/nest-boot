import { evaluateMastraPrimitiveDiscovery } from "./evaluate-mastra-primitive-discovery.util.js";

/**
 * Evaluates whether a Mastra primitive (`Tool`, sub-`Agent`, or `Workflow`) is
 * discoverable by an `Agent` under `@PreAuthorize(...)` metadata in the current `RequestContext`.
 * Primitives without `@PreAuthorize(...)` metadata are unrestricted.
 * @param target - Candidate tool, sub-agent, or workflow
 * @param options - Discovery call options (e.g. `{ requestContext }`)
 * @returns `true` when the primitive has no `@PreAuthorize` metadata or all `@PreAuthorize` requirements pass
 */
export async function canDiscoverMastraPrimitive(
  target: unknown,
  options?: unknown,
): Promise<boolean> {
  return await evaluateMastraPrimitiveDiscovery(target, options);
}
