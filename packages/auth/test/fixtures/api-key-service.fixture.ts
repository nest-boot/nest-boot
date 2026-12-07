import { EntityManager, ref } from "@mikro-orm/core";
import { RequestContext } from "@nest-boot/request-context";
import { it as baseIt, type Mock, type Mocked } from "vitest";

import { ApiKey } from "../../src/api-key/entities/api-key.entity.js";
import { UserApiKeyService } from "../../src/api-key/services/user-api-key.service.js";
import { WorkspaceApiKeyService } from "../../src/api-key/services/workspace-api-key.service.js";
import * as abilityHelpers from "../../src/common/utils/authorize.util.js";
import { SELECTED_WORKSPACE } from "../../src/core/constants/auth.constants.js";
import { User } from "../../src/core/entities/user.entity.js";
import type { AuthModuleOptions } from "../../src/core/interfaces/auth-module-options.interface.js";
import * as assertCurrentUserUtil from "../../src/core/utils/assert-current-user.util.js";
import * as assertCurrentWorkspaceUtil from "../../src/core/utils/assert-current-workspace.util.js";
import * as assertCurrentWorkspaceMemberUtil from "../../src/core/utils/assert-current-workspace-member.util.js";
import { resolveApiKeyOptions } from "../../src/core/utils/resolve-api-key-options.util.js";
import { Workspace } from "../../src/workspace/entities/workspace.entity.js";
import { WorkspaceMember } from "../../src/workspace/entities/workspace-member.entity.js";
import { WorkspaceMemberService } from "../../src/workspace/services/workspace-member.service.js";
import { createTestAuthContext } from "./auth-context.fixture.js";
import { createTestApiKeyService } from "./auth-context.fixture.js";
import { withAuthTestFeatures } from "./enabled-auth-features.fixture.js";
import { persistedEntity } from "./persisted-entity.fixture.js";

/**
 * Returns workspace fixture with deterministic identifiers.
 * @returns Workspace fixture with deterministic identifiers.
 */
export function createTestWorkspace(): Workspace {
  return Object.assign(persistedEntity(new Workspace()), {
    id: "workspace-1",
    name: "Acme",
  });
}

/**
 * Returns user fixture with deterministic identifiers.
 * @returns User fixture with deterministic identifiers.
 */
export function createTestUser(): User {
  return Object.assign(persistedEntity(new User()), {
    id: "user-1",
    name: "Alice",
    email: "alice@example.com",
    emailVerified: true,
  });
}

/**
 * Returns member fixture with deterministic identifiers.
 * @returns WorkspaceMember fixture with deterministic identifiers.
 */
export function createTestWorkspaceMember(): WorkspaceMember {
  return Object.assign(persistedEntity(new WorkspaceMember()), {
    id: "member-1",
    roles: ["owner"],
    status: "ACTIVE",
    user: ref(User, createTestUser()),
    permissions: [],
    workspace: {
      id: "workspace-1",
    } as WorkspaceMember["workspace"],
  });
}

/**
 * Returns api key fixture with deterministic identifiers.
 * @returns Api key fixture with deterministic identifiers.
 */
export function createTestApiKey(): ApiKey {
  return Object.assign(persistedEntity(new ApiKey()), {
    id: "api-key-1",
    name: "Deploy key",
    start: "sk012345",
    prefix: "sk",
    key: "hashed-key",
    revokedAt: null,
    permissions: [],
    updatedAt: new Date(),
    lastUsedAt: null,
    expiresAt: null,
    member: ref(WorkspaceMember, createTestWorkspaceMember()),
  });
}

/**
 * Runs an API key service test within an isolated request context.
 * @param name - Name used to identify the resource.
 * @param callback - Work to execute in the supplied context.
 */
export function apiKeyTest(
  name: string,
  callback: () => void | Promise<void>,
): void {
  baseIt(name, async () => {
    await RequestContext.run(
      async () => {
        RequestContext.set(User, createTestUser());
        RequestContext.set(SELECTED_WORKSPACE, createTestWorkspace());
        RequestContext.set(WorkspaceMember, createTestWorkspaceMember());
        await callback();
      },
      { type: "test" },
    );
  });
}

/**
 * Returns test service and its mocked dependencies.
 * @param configuration - Authentication configuration used by the fixture.
 * @returns Test service and its mocked dependencies.
 */
export function createService(
  configuration: Pick<
    AuthModuleOptions,
    "apiKey" | "user" | "workspace" | "buildAbility"
  > = {},
) {
  const writeQuery: Record<"update" | "where" | "returning" | "execute", Mock> =
    {
      update: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      returning: vi.fn().mockReturnThis(),
      execute: vi.fn().mockResolvedValue({ updatedAt: new Date() }),
    };
  const em = {
    setSessionContext: vi.fn(),
    getContext: vi.fn().mockReturnThis(),
    getSessionContext:
      vi.fn<() => import("@mikro-orm/core").SessionContext | undefined>(),
    isInTransaction: vi.fn(() => false),
    fork: vi.fn(),
    create: vi.fn((_entity, data) => {
      const entity = Object.assign(persistedEntity(new _entity()), data);
      if (entity instanceof WorkspaceMember && entity.type === undefined) {
        entity.type = entity.user ? "USER" : "SERVICE_ACCOUNT";
      }
      return entity;
    }),
    findOne: vi.fn(),
    populate: vi.fn().mockImplementation((entity) => Promise.resolve(entity)),
    refreshOrFail: vi.fn((entity) => Promise.resolve(entity)),
    applyFilters: vi.fn((_entity, where) => Promise.resolve(where)),
    createQueryBuilder: vi.fn(() => ({
      ...writeQuery,
      select: vi.fn().mockReturnThis(),
      toRaw: vi.fn().mockReturnValue("member-query"),
    })),
    nativeUpdate: vi.fn().mockResolvedValue(1),
    transactional: vi.fn(),
    flush: vi.fn(),
    persist: vi.fn(),
    remove: vi.fn().mockReturnThis(),
  } as unknown as Mocked<EntityManager>;
  em.persist.mockReturnValue(em);
  em.transactional.mockImplementation(async (callback) => await callback(em));
  const options = {
    ...configuration,
    workspace: { ...configuration.workspace, enabled: true },
  } as unknown as AuthModuleOptions;
  const authorization = {
    assertCurrentUser: vi
      .spyOn(assertCurrentUserUtil, "assertCurrentUser")
      .mockImplementation(vi.fn()),
    assertCurrentWorkspaceMember: vi.spyOn(
      assertCurrentWorkspaceMemberUtil,
      "assertCurrentWorkspaceMember",
    ),
    assertCurrentWorkspace: vi.spyOn(
      assertCurrentWorkspaceUtil,
      "assertCurrentWorkspace",
    ),
    authorize: vi
      .spyOn(abilityHelpers, "authorize")
      .mockImplementation(vi.fn()),
  };
  const featureOptions = withAuthTestFeatures(options);
  const resolvedOptions: AuthModuleOptions = {
    ...featureOptions,
    apiKey: resolveApiKeyOptions(featureOptions.apiKey),
  };
  const userService = new UserApiKeyService(
    em,
    resolvedOptions,
    createTestApiKeyService(em, resolvedOptions),
  );
  const workspaceService = new WorkspaceApiKeyService(
    em,
    resolvedOptions,
    createTestApiKeyService(em, resolvedOptions),
    new WorkspaceMemberService(
      em,
      resolvedOptions,
      createTestAuthContext(em, resolvedOptions),
    ),
  );
  return {
    writeQuery,
    authorization,
    em,
    service: {
      getUserApiKeyPermissions:
        userService.getUserApiKeyPermissions.bind(userService),
      getWorkspaceApiKeyPermissions:
        workspaceService.getWorkspaceApiKeyPermissions.bind(workspaceService),
      getUserApiKey: userService.getUserApiKey.bind(userService),
      getWorkspaceApiKey:
        workspaceService.getWorkspaceApiKey.bind(workspaceService),
      getUserApiKeyConnection:
        userService.getUserApiKeyConnection.bind(userService),
      getWorkspaceApiKeyConnection:
        workspaceService.getWorkspaceApiKeyConnection.bind(workspaceService),
      createUserApiKey: userService.createUserApiKey.bind(userService),
      createWorkspaceApiKey:
        workspaceService.createWorkspaceApiKey.bind(workspaceService),
      updateUserApiKey: userService.updateUserApiKey.bind(userService),
      updateWorkspaceApiKey:
        workspaceService.updateWorkspaceApiKey.bind(workspaceService),
      revokeUserApiKey: userService.revokeUserApiKey.bind(userService),
      revokeWorkspaceApiKey:
        workspaceService.revokeWorkspaceApiKey.bind(workspaceService),
      deleteUserApiKey: userService.deleteUserApiKey.bind(userService),
      deleteWorkspaceApiKey:
        workspaceService.deleteWorkspaceApiKey.bind(workspaceService),
    },
  };
}
