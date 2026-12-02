import { getAuthAbility } from "@nest-boot/auth";

import { SOURCE_PRIMITIVE } from "../constants/agent-discovery.constants.js";
import type { DiscoveryWrappedPrimitive } from "../interfaces/discovery-wrapped-primitive.interface.js";
import { evaluateCanRequirementsFrom } from "./evaluate-can-requirements-from.util.js";
import { getCanRequirements } from "./get-can-requirements.util.js";
import { isPermissionDenialError } from "./is-permission-denial-error.util.js";

/**
 * Evaluates `@Can(...)` discovery eligibility synchronously when possible, returning a
 * `Promise<boolean>` only when a dynamic `@Can` callback is asynchronous.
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
  const requirements = getCanRequirements(effectiveTarget);
  if (requirements.length === 0) {
    return true;
  }

  try {
    // Require a prepared authenticated ability before invoking any subject callback.
    getAuthAbility();
  } catch (error) {
    if (isPermissionDenialError(error)) {
      return false;
    }
    throw error;
  }

  return evaluateCanRequirementsFrom(effectiveTarget, requirements, 0, options);
}
