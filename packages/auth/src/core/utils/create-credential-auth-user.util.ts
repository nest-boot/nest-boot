import type { EntityManager } from "@mikro-orm/core";
import type { HashService } from "@nest-boot/hash";

import type { CreateUserOptions } from "../../admin/interfaces/create-user-options.interface.js";
import { assertCanGrantPermissions } from "../../common/utils/assert-can-grant-permissions.util.js";
import { authorize } from "../../common/utils/authorize.util.js";
import { resolveAuthCatalog } from "../../common/utils/resolve-auth-catalog.util.js";
import { resolveRolePermissions } from "../../common/utils/resolve-role-permissions.util.js";
import { runAuthQuery } from "../../common/utils/run-auth-query.util.js";
import { DEFAULT_USER_ROLE } from "../constants/user.constants.js";
import { Account } from "../entities/account.entity.js";
import { User } from "../entities/user.entity.js";
import type { AuthModuleOptions } from "../interfaces/auth-module-options.interface.js";
import { assertCredentialPasswordLength } from "./assert-credential-password-length.util.js";
import { hashCredentialPassword } from "./hash-credential-password.util.js";
import { normalizeAuthPermissions } from "./normalize-auth-permissions.util.js";
import { normalizeAuthRoles } from "./normalize-auth-roles.util.js";

const CREDENTIAL_ISSUER = "local:credential";
const CREDENTIAL_PROVIDER_ID = "credential";

/**
 * Validates and persists a user together with its local credential account.
 * @param em - Entity manager used for persistence.
 * @param options - Authentication module configuration.
 * @param hashService - Service used to hash the initial password.
 * @param input - Requested field values for the new user.
 * @returns Persisted user entity.
 */
export async function createCredentialAuthUser(
  em: EntityManager,
  options: AuthModuleOptions,
  hashService: HashService,
  input: CreateUserOptions,
): Promise<User> {
  return await runAuthQuery(em, async (queryEm) => {
    assertCredentialPasswordLength(options, input.password);
    const { permissions: availablePermissions, roles: availableRoles } =
      resolveAuthCatalog(options, "user");
    const permissions = normalizeAuthPermissions(
      input.permissions ?? [],
      availablePermissions,
      "User",
    );
    const defaultRole = options.user?.defaultRole ?? DEFAULT_USER_ROLE;
    const roles = normalizeAuthRoles(
      input.roles ?? [defaultRole],
      availableRoles,
    );
    assertCanGrantPermissions(options, "user", [
      ...resolveRolePermissions(options, "user", roles),
      ...permissions,
    ]);
    const email = input.email.trim().toLowerCase();
    const password = await hashCredentialPassword(
      options,
      hashService,
      input.password,
    );

    return await queryEm.transactional(
      async (tx) => {
        const user = tx.create(User, {
          email,
          emailVerified: false,
          name: input.name,
          permissions,
          roles,
        });
        authorize("create", user);
        if (input.roles !== undefined) {
          authorize("set-roles", user);
        }
        if (input.permissions !== undefined) {
          authorize("set-permissions", user);
        }
        tx.persist(user);
        await tx.flush();

        const userId = String(user.id);
        const account = tx.create(Account, {
          accountId: userId,
          issuer: CREDENTIAL_ISSUER,
          password,
          providerId: CREDENTIAL_PROVIDER_ID,
          user,
        });
        tx.persist(account);
        await tx.flush();
        return user;
      },
      { clear: true },
    );
  });
}
