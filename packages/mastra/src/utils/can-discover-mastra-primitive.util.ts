import { evaluateMastraPrimitiveDiscovery } from "./evaluate-mastra-primitive-discovery.util.js";

/**
 * Evaluates whether a Mastra primitive (`Tool`, sub-`Agent`, or `Workflow`) is
 * discoverable by an `Agent` under `@MastraAuthorize(...)` metadata in the current `RequestContext`.
 * Primitives without `@MastraAuthorize(...)` metadata are unrestricted.
 * @param target - Candidate tool, sub-agent, or workflow
 * @param options - Discovery call options (e.g. `{ requestContext }`)
 * @returns `true` when the primitive has no `@MastraAuthorize` metadata or all `@MastraAuthorize` requirements pass
 */
export async function canDiscoverMastraPrimitive(
  target: unknown,
  options?: unknown,
): Promise<boolean> {
  return await evaluateMastraPrimitiveDiscovery(target, options);
}
