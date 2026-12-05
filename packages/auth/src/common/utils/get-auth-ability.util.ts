import { RequestContext } from "@nest-boot/request-context";
import { ForbiddenException } from "@nestjs/common";

import { AuthAbility } from "../auth.ability.js";

/**
 * Returns the current request's prepared ability or throws ForbiddenException.
 * Retrieve the instance again after identity changes; do not cache it across requests.
 * @returns Ability stored in the current request context.
 */
export function getAuthAbility(): AuthAbility {
  if (!RequestContext.isActive()) {
    throw new ForbiddenException("Permission ability is not available");
  }
  return RequestContext.getOrThrow(
    AuthAbility,
    () => new ForbiddenException("Permission ability is not available"),
  );
}
