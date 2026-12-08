import type { EntityManager } from "@mikro-orm/core";
import { ForbiddenException } from "@nestjs/common";

import type { ImpersonationOptions } from "../../admin/interfaces/impersonation-options.interface.js";
import { authorize } from "../../common/utils/authorize.util.js";
import {
  DEFAULT_USER_ADMIN_ROLES,
  DEFAULT_USER_ROLE,
} from "../constants/user.constants.js";
import type { User } from "../entities/user.entity.js";
import type { AuthModuleOptions } from "../interfaces/auth-module-options.interface.js";
import type { AuthenticatedSession } from "../interfaces/authenticated-session.interface.js";
import { createAuthSession } from "./create-auth-session.util.js";

/**
 * Authorizes impersonation and creates a session representing the target user.
 * @param em - Entity manager used for persistence.
 * @param options - Authentication module configuration.
 * @param administrator - Administrator starting the impersonation session.
 * @param user - Target user to impersonate.
 * @param input - Optional request metadata for the created session.
 * @returns Impersonation session and represented user.
 */
export async function impersonateAuthUser(
  em: EntityManager,
  options: AuthModuleOptions,
  administrator: User,
  user: User,
  input: ImpersonationOptions = {},
): Promise<AuthenticatedSession> {
  authorize("impersonate", user);
  const adminRoles = new Set(
    options.user?.adminRoles ?? DEFAULT_USER_ADMIN_ROLES,
  );
  const defaultRole = options.user?.defaultRole ?? DEFAULT_USER_ROLE;
  if ((user.roles ?? [defaultRole]).some((role) => adminRoles.has(role))) {
    authorize("impersonate-admin", user);
  }
  if (
    user.banned &&
    (!user.banExpiresAt || user.banExpiresAt.getTime() > Date.now())
  ) {
    throw new ForbiddenException("Banned users cannot be impersonated");
  }
  const session = await em.transactional(
    async (tx) => {
      const created = createAuthSession(tx, options, user, {
        ...input,
        impersonatedBy: administrator,
      });
      await tx.persist(created).flush();
      return created;
    },
    { clear: true },
  );
  return { session, user };
}
