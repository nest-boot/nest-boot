import { type AuthAbility, getAuthAbility } from "@nest-boot/auth";

import { SOURCE_PRIMITIVE } from "../constants/agent-discovery.constants.js";
import type { DiscoveryWrappedPrimitive } from "../interfaces/discovery-wrapped-primitive.interface.js";
import { evaluateMastraAuthorizeRequirementsFrom } from "./evaluate-mastra-authorize-requirements-from.util.js";
import { getMastraAuthorizeRequirements } from "./get-mastra-authorize-requirements.util.js";
import { isPermissionDenialError } from "./is-permission-denial-error.util.js";

/**
 * Evaluates `@MastraAuthorize(...)` discovery eligibility synchronously when possible, returning a
 * `Promise<boolean>` only when a dynamic `@MastraAuthorize` predicate is asynchronous.
 * @param target - Candidate tool, sub-agent, or workflow
 * @param options - Discovery call options (e.g. `{ requestContext }`)
 * @returns `boolean` or `Promise<boolean>`
 */
export function evaluateMastraPrimitiveDiscovery(
  target: unknown,
  options?: unknown,
): boolean | Promise<boolean> {
  if (typeof target !== "object" || target === null) {
    return true;
  }

  const effectiveTarget =
    (target as DiscoveryWrappedPrimitive)[SOURCE_PRIMITIVE] ?? target;
  const requirements = getMastraAuthorizeRequirements(effectiveTarget);
  if (requirements.length === 0) {
    return true;
  }

  let ability: AuthAbility;
  try {
    // Require a prepared authenticated ability before invoking any predicate.
    ability = getAuthAbility();
  } catch (error) {
    if (isPermissionDenialError(error)) {
      return false;
    }
    throw error;
  }

  return evaluateMastraAuthorizeRequirementsFrom(
    effectiveTarget,
    ability,
    requirements,
    0,
    options,
  );
}
