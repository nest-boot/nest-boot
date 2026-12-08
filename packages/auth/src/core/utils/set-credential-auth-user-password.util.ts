import type { EntityManager } from "@mikro-orm/core";
import type { HashService } from "@nest-boot/hash";

import { Account } from "../entities/account.entity.js";
import type { User } from "../entities/user.entity.js";
import type { AuthModuleOptions } from "../interfaces/auth-module-options.interface.js";
import { assertCredentialPasswordLength } from "./assert-credential-password-length.util.js";
import { hashCredentialPassword } from "./hash-credential-password.util.js";

const CREDENTIAL_ISSUER = "local:credential";
const CREDENTIAL_PROVIDER_ID = "credential";

/**
 * Hashes and sets or creates the local credential password for an authorized user.
 * @param em - Entity manager used for persistence.
 * @param options - Authentication module configuration.
 * @param hashService - Service used to hash the new password.
 * @param user - Target user whose credential password is updated.
 * @param newPassword - New plaintext password to validate and store.
 */
export async function setCredentialAuthUserPassword(
  em: EntityManager,
  options: AuthModuleOptions,
  hashService: HashService,
  user: User,
  newPassword: string,
): Promise<void> {
  assertCredentialPasswordLength(options, newPassword);
  const password = await hashCredentialPassword(
    options,
    hashService,
    newPassword,
  );
  await em.transactional(
    async (tx) => {
      const account = await tx.findOne(
        Account,
        {
          issuer: CREDENTIAL_ISSUER,
          accountId: String(user.id),
          providerId: CREDENTIAL_PROVIDER_ID,
          user: String(user.id),
        },
        { filters: false },
      );

      if (account) {
        account.password = password;
      } else {
        tx.persist(
          tx.create(Account, {
            accountId: String(user.id),
            issuer: CREDENTIAL_ISSUER,
            password,
            providerId: CREDENTIAL_PROVIDER_ID,
            user,
          }),
        );
      }
      await tx.flush();
    },
    { clear: true },
  );
}
