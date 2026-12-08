import { EntityManager } from "@mikro-orm/core";
import { HashService } from "@nest-boot/hash";
import { type Mock, type Mocked, vi } from "vitest";

import type { AuthModuleOptions } from "../../src/core/interfaces/auth-module-options.interface.js";
import { UserService } from "../../src/core/services/user.service.js";
import { UserDeletionService } from "../../src/core/services/user-deletion.service.js";
import { mockAuthorization } from "../mock-authorization.js";
import { createTestAuthContext } from "./auth-context.fixture.js";
import { withAuthTestFeatures } from "./enabled-auth-features.fixture.js";

/**
 * Returns test service and its mocked dependencies.
 * @param useCustomHash - Whether to use the fixture's custom password hash.
 * @param user - User role and permission configuration for the fixture.
 * @param emailAndPassword - Email and password authentication options.
 * @returns Test service and its mocked dependencies.
 */
export function createUserServiceTest(
  useCustomHash = true,
  user: NonNullable<AuthModuleOptions["user"]> &
    Pick<AuthModuleOptions, "buildAbility"> = {},
  emailAndPassword: NonNullable<AuthModuleOptions["emailAndPassword"]> = {},
) {
  const em = {
    setSessionContext: vi.fn(),
    getContext: vi.fn().mockReturnThis(),
    getSessionContext:
      vi.fn<() => import("@mikro-orm/core").SessionContext | undefined>(),
    isInTransaction: vi.fn(() => false),
    fork: vi.fn(),
    assign: vi.fn((entity, input) => Object.assign(entity, input)),
    create: vi.fn((Entity, input) => Object.assign(new Entity(), input)),
    find: vi.fn(),
    findOne: vi.fn(),
    flush: vi.fn(),
    nativeDelete: vi.fn(),
    nativeUpdate: vi.fn(),
    persist: vi.fn(),
    remove: vi.fn(),
    transactional: vi.fn(),
  } as unknown as Mocked<EntityManager>;
  em.persist.mockReturnValue(em);
  em.remove.mockReturnValue(em);
  em.transactional.mockImplementation(async (callback) => await callback(em));
  const hash: Mock = vi.fn();
  const hashServiceHash: Mock = vi.fn();
  const hashService = {
    hash: hashServiceHash,
  } as unknown as HashService;
  const options = {
    workspace: { enabled: true },
    emailAndPassword: {
      ...emailAndPassword,
      password: {
        ...emailAndPassword.password,
        ...(useCustomHash ? { hash } : {}),
      },
    },
    user,
    buildAbility: user.buildAbility,
    session: { expiresIn: 3600 },
  } as unknown as AuthModuleOptions;
  const authorization = mockAuthorization();
  const userDeletionService = {
    deleteUser: vi.fn(),
  } as unknown as Mocked<UserDeletionService>;
  return {
    authorization,
    em,
    options,
    hash,
    hashServiceHash,
    userDeletionService,
    service: new UserService(
      em,
      withAuthTestFeatures(options),
      hashService,
      userDeletionService,
      createTestAuthContext(em, withAuthTestFeatures(options)),
    ),
  };
}
