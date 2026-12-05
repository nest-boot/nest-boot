import { MASTRA_AUTHORIZE_METADATA } from "../constants/mastra-authorize.constants.js";
import type { MastraAuthorizePredicate } from "../types/mastra-authorize-predicate.type.js";

/**
 * Collects class-level `@MastraAuthorize(...)` predicates declared on a Mastra primitive
 * (including the original subclass when evaluating a `__fork()` agent clone).
 * @param effectiveTarget - Unwrapped tool, sub-agent, or workflow object
 * @returns Ordered class-level `@MastraAuthorize` predicates
 */
export function getMastraAuthorizeRequirements(
  effectiveTarget: object,
): MastraAuthorizePredicate[] {
  const proto = Object.getPrototypeOf(effectiveTarget) as {
    constructor?: unknown;
  } | null;
  const ctor = proto?.constructor;

  if (typeof ctor !== "function" || ctor === Object) {
    return [];
  }

  return (
    (Reflect.getMetadata(MASTRA_AUTHORIZE_METADATA, ctor) as
      | MastraAuthorizePredicate[]
      | undefined) ?? []
  );
}
