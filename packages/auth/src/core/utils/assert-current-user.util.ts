import { RequestContext } from "@nest-boot/request-context";
import { ForbiddenException } from "@nestjs/common";

import { User } from "../entities/user.entity.js";

/**
 * Validates the identity bound to a self-service operation.
 * @param user - Value used for this operation.
 */
export function assertCurrentUser(user: User): void {
  const authUser = RequestContext.isActive()
    ? RequestContext.get(User)
    : undefined;

  if (!authUser || String(authUser.id) !== String(user.id)) {
    throw new ForbiddenException("The operation belongs to another user");
  }
}
