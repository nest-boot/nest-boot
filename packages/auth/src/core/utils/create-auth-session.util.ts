import { randomBytes } from "node:crypto";

import type { EntityManager } from "@mikro-orm/core";

import type { ImpersonationOptions } from "../../admin/interfaces/impersonation-options.interface.js";
import { Session } from "../entities/session.entity.js";
import type { User } from "../entities/user.entity.js";
import type { AuthModuleOptions } from "../interfaces/auth-module-options.interface.js";

/**
 * Instantiates a new session entity with configured expiration and request metadata.
 * @param em - Entity manager used to instantiate the session.
 * @param options - Authentication module configuration.
 * @param user - User represented by the session.
 * @param input - Optional request metadata and impersonating administrator.
 * @returns Unpersisted session entity.
 */
export function createAuthSession(
  em: EntityManager,
  options: AuthModuleOptions,
  user: User,
  input: ImpersonationOptions & { impersonatedBy?: User } = {},
): Session {
  const expiresIn = options.session?.expiresIn ?? 60 * 60 * 24 * 7;
  return em.create(Session, {
    expiresAt: new Date(Date.now() + expiresIn * 1000),
    impersonatedBy: input.impersonatedBy ?? null,
    ipAddress: input.ipAddress ?? null,
    token: randomBytes(32).toString("base64url"),
    userAgent: input.userAgent ?? null,
    user,
  });
}
