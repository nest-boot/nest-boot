import { RequestContext } from "@nest-boot/request-context";
import { ForbiddenException } from "@nestjs/common";

import { Session } from "../entities/session.entity.js";

/**
 * Validates the identity bound to a self-service operation.
 * @param session - Value used for this operation.
 */
export function assertCurrentSession(session: Session): void {
  const currentSession = RequestContext.isActive()
    ? RequestContext.get(Session)
    : undefined;

  if (!currentSession?.token || currentSession.token !== session.token) {
    throw new ForbiddenException("The operation belongs to another session");
  }
}
