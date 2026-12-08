import { type EntityManager, Reference } from "@mikro-orm/core";

import type { ImpersonationOptions } from "../../admin/interfaces/impersonation-options.interface.js";
import type { Session } from "../entities/session.entity.js";
import { User } from "../entities/user.entity.js";
import type { AuthModuleOptions } from "../interfaces/auth-module-options.interface.js";
import type { AuthenticatedSession } from "../interfaces/authenticated-session.interface.js";
import { RevokedAuthenticationException } from "../revoked-authentication.exception.js";
import { assertCurrentSession } from "./assert-current-session.util.js";
import { createAuthSession } from "./create-auth-session.util.js";

/**
 * Ends impersonation and issues a replacement session for the original administrator.
 * @param em - Entity manager used for persistence.
 * @param options - Authentication module configuration.
 * @param currentSession - Active impersonation session to end.
 * @param input - Optional request metadata for the restored administrator session.
 * @param assertCanCommit - Guard verifying identity revocation occurs outside an outer transaction.
 * @param clearAuthContext - Callback clearing request authentication state when needed.
 * @returns Restored administrator session and user, or null if unavailable.
 */
export async function stopImpersonatingAuthUser(
  em: EntityManager,
  options: AuthModuleOptions,
  currentSession: Session,
  input: ImpersonationOptions,
  assertCanCommit: (user: User) => void,
  clearAuthContext: () => void,
): Promise<AuthenticatedSession | null> {
  assertCurrentSession(currentSession);
  const impersonatedByReference = currentSession.impersonatedBy;
  if (!impersonatedByReference) {
    return null;
  }

  assertCanCommit(Reference.unwrapReference(impersonatedByReference));
  const result = await em.transactional(
    async (tx) => {
      const impersonatedBy = Reference.unwrapReference<User>(
        impersonatedByReference,
      );
      const administrator = await tx.findOne(
        User,
        { id: String(impersonatedBy.id) },
        { filters: false },
      );
      if (!administrator) {
        return null;
      }
      if (
        administrator.banned &&
        (!administrator.banExpiresAt ||
          administrator.banExpiresAt.getTime() > Date.now())
      ) {
        await tx.remove(currentSession).flush();
        return "banned-administrator" as const;
      }

      const session = createAuthSession(tx, options, administrator, input);
      tx.remove(currentSession).persist(session);
      await tx.flush();
      return { session, user: administrator };
    },
    { clear: true },
  );
  // A missing administrator has already cascaded deletion to this session.
  if (result === null) {
    clearAuthContext();
  }
  // Publish the committed revocation even when restoration returns an error.
  if (result === "banned-administrator") {
    clearAuthContext();
    throw new RevokedAuthenticationException(
      "Banned administrators cannot restore their session",
    );
  }
  return result;
}
