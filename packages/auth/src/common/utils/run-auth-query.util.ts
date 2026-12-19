import { EntityManager } from "@mikro-orm/core";
import { RequestContext } from "@nest-boot/request-context";

import { Session } from "../../core/entities/session.entity.js";
import { User } from "../../core/entities/user.entity.js";
import { RevokedAuthenticationException } from "../../core/revoked-authentication.exception.js";
import { clearAuthenticationContext } from "../../core/utils/clear-authentication-context.util.js";
import { getCurrentAccessCredential } from "./get-current-access-credential.util.js";

/**
 * Runs service-authorized persistence without the application's database session.
 * Never changes the caller's EntityManager or detaches an active transaction.
 * @param em - Entity manager used for persistence.
 * @param callback - Work to execute in the supplied context.
 * @returns Callback result from the authentication persistence context.
 */
export async function runAuthQuery<T>(
  em: EntityManager,
  callback: (em: EntityManager) => Promise<T>,
): Promise<T> {
  const current = em.getContext(false);
  if (!current.getSessionContext() && !current.global) {
    return await callback(current);
  }
  if (current.isInTransaction()) {
    throw new Error(
      "Auth persistence cannot bypass an active RLS transaction. Call Auth services before starting the scoped transaction.",
    );
  }

  // A clean identity map is intentional: flushing auth changes must not also
  // flush unrelated, pending application writes under the base database role.
  const fork = current.fork();
  // eslint-disable-next-line nest-boot/database-no-session-context-mutation -- Auth persistence drops the inherited role on a fresh, isolated fork.
  fork.clearSessionContext();
  const run = () => {
    RequestContext.set(EntityManager, fork);
    return callback(fork);
  };

  if (RequestContext.isActive()) {
    const hasIdentity = () =>
      Boolean(
        RequestContext.get(User) ??
        RequestContext.get(Session) ??
        getCurrentAccessCredential(),
      );
    const authenticated = hasIdentity();
    const { result, revoked } = await RequestContext.run(async () => ({
      result: await run(),
      revoked: authenticated && !hasIdentity(),
    })).catch((error: unknown) => {
      // Only an explicit post-commit rejection can revoke identity on failure.
      if (error instanceof RevokedAuthenticationException) {
        clearAuthenticationContext(current);
      }
      throw error;
    });
    // Publish an explicit, successful credential revocation back to the caller.
    // Other failed operations leave its identity and scoped manager unchanged.
    if (revoked) {
      clearAuthenticationContext(current);
    }
    return result;
  }
  return await RequestContext.run(run, { type: "auth-persistence" });
}
