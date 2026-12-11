import { EntityManager } from "@mikro-orm/core";
import { HashService } from "@nest-boot/hash";
import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";

import { MODULE_OPTIONS_TOKEN } from "../../auth.constants.js";
import { assertCanGrantPermissions } from "../../common/utils/assert-can-grant-permissions.util.js";
import { authorize } from "../../common/utils/authorize.util.js";
import { resolveAuthCatalog } from "../../common/utils/resolve-auth-catalog.util.js";
import { resolveRolePermissions } from "../../common/utils/resolve-role-permissions.util.js";
import { runAuthQuery } from "../../common/utils/run-auth-query.util.js";
import {
  DEFAULT_MAX_PASSWORD_LENGTH,
  DEFAULT_MIN_PASSWORD_LENGTH,
  DEFAULT_USER_ROLE,
} from "../../core/constants/user.constants.js";
import { User } from "../../core/entities/user.entity.js";
import type { AuthModuleOptions } from "../../core/interfaces/auth-module-options.interface.js";
import { AccountRepository } from "../../core/repositories/account.repository.js";
import { UserRepository } from "../../core/repositories/user.repository.js";
import { normalizeAuthPermissions } from "../../core/utils/normalize-auth-permissions.util.js";
import { normalizeAuthRoles } from "../../core/utils/normalize-auth-roles.util.js";
import type { CreateUserOptions } from "../interfaces/create-user-options.interface.js";

const CREDENTIAL_ISSUER = "local:credential";
const CREDENTIAL_PROVIDER_ID = "credential";

/** Internal collaborator managing administrative credential user creation and password updates. */
@Injectable()
export class AdminUserCredentialService {
  /**
   * Creates a new AdminUserCredentialService instance.
   * @param accountRepository - Repository for account records.
   * @param userRepository - Repository for user records.
   * @param em - Entity manager used for persistence.
   * @param options - Authentication module configuration.
   * @param hashService - Service for hashing credential passwords.
   */
  constructor(
    private readonly accountRepository: AccountRepository,
    private readonly userRepository: UserRepository,
    private readonly em: EntityManager,
    @Inject(MODULE_OPTIONS_TOKEN)
    private readonly options: AuthModuleOptions = {},
    private readonly hashService: HashService,
  ) {}

  /**
   * Validates and persists a user together with its local credential account.
   * @param input - Requested field values for the new user.
   * @returns Persisted user entity.
   */
  async createUser(input: CreateUserOptions): Promise<User> {
    return await runAuthQuery(this.em, async (queryEm) => {
      this.assertPasswordLength(input.password);
      const { permissions: availablePermissions, roles: availableRoles } =
        resolveAuthCatalog(this.options, "user");
      const permissions = normalizeAuthPermissions(
        input.permissions ?? [],
        availablePermissions,
        "User",
      );
      const defaultRole = this.options.user?.defaultRole ?? DEFAULT_USER_ROLE;
      const roles = normalizeAuthRoles(
        input.roles ?? [defaultRole],
        availableRoles,
      );
      assertCanGrantPermissions(this.options, "user", [
        ...resolveRolePermissions(this.options, "user", roles),
        ...permissions,
      ]);
      const email = input.email.trim().toLowerCase();
      const password = await this.hashPassword(input.password);

      return await queryEm.transactional(
        async (tx) => {
          const user = this.userRepository.withManager(tx).create({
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
          const account = this.accountRepository.withManager(tx).create({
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

  /**
   * Authorizes, hashes, and sets or creates a user's local credential password.
   * @param target - User entity or identifier to authorize.
   * @param newPassword - New plaintext password to validate and store.
   */
  async setUserPassword(
    target: User | string,
    newPassword: string,
  ): Promise<void> {
    await runAuthQuery(this.em, async (queryEm) => {
      const user = await this.resolveUser(target, queryEm);
      authorize("set-password", user);
      this.assertPasswordLength(newPassword);
      const password = await this.hashPassword(newPassword);

      await queryEm.transactional(
        async (tx) => {
          const account = await this.accountRepository.withManager(tx).findOne(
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
              this.accountRepository.withManager(tx).create({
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
    });
  }

  private assertPasswordLength(password: string): void {
    const minimum =
      this.options.emailAndPassword?.minPasswordLength ??
      DEFAULT_MIN_PASSWORD_LENGTH;
    const maximum =
      this.options.emailAndPassword?.maxPasswordLength ??
      DEFAULT_MAX_PASSWORD_LENGTH;

    if (password.length < minimum) {
      throw new BadRequestException(
        `Password must contain at least ${String(minimum)} characters`,
      );
    }
    if (password.length > maximum) {
      throw new BadRequestException(
        `Password must contain at most ${String(maximum)} characters`,
      );
    }
  }

  private async hashPassword(password: string): Promise<string> {
    return await (
      this.options.emailAndPassword?.password?.hash ??
      ((value: string) => this.hashService.hash(value))
    )(password);
  }

  private async resolveUser(
    user: User | string,
    em: EntityManager,
  ): Promise<User> {
    if (typeof user !== "string") {
      return user;
    }
    const entity = await this.userRepository
      .withManager(em)
      .findOne({ id: user }, { refresh: true });
    if (!entity) {
      throw new NotFoundException("User not found");
    }
    return entity;
  }
}
