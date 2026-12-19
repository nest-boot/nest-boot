import { EntityManager, type SessionContext } from "@mikro-orm/core";
import { RequestContext } from "@nest-boot/request-context";
import { BadRequestException } from "@nestjs/common";

/**
 * Starts a fresh unit of work for a new authorization scope.
 * @param em - Current request manager or a standalone manager.
 * @param session - Auth role and session variables.
 */
export function setAuthSession(
  em: EntityManager,
  session: SessionContext,
): void {
  if (!RequestContext.get(EntityManager)) {
    // eslint-disable-next-line nest-boot/database-no-session-context-mutation -- Standalone managers cannot be rebound and their identity map is cleared immediately.
    em.setSessionContext(session);
    em.clear();
    return;
  }
  if (em.isInTransaction()) {
    throw new BadRequestException(
      "Change request authentication outside an active transaction",
    );
  }
  RequestContext.set(
    EntityManager,
    em.fork({
      useContext: true,
      session: {
        ...session,
        variables: {
          ...em.getSessionContext()?.variables,
          ...session.variables,
        },
      },
    }),
  );
}
