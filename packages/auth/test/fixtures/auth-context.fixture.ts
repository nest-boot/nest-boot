import type { EntityManager, SessionContext } from "@mikro-orm/core";
import { RequestContext } from "@nest-boot/request-context";
import { vi } from "vitest";

import { ApiKey } from "../../src/api-key/entities/api-key.entity.js";
import { ApiKeyService } from "../../src/api-key/services/api-key.service.js";
import type { ApiKeyRecord } from "../../src/api-key/types/api-key-record.type.js";
import { AuthAbility } from "../../src/common/auth.ability.js";
import { invalidateRequestPermissions } from "../../src/common/utils/invalidate-request-permissions.util.js";
import { SELECTED_WORKSPACE } from "../../src/core/constants/auth.constants.js";
import { Session } from "../../src/core/entities/session.entity.js";
import { User } from "../../src/core/entities/user.entity.js";
import type { AuthContextPatch } from "../../src/core/interfaces/auth-context-patch.interface.js";
import type { AuthModuleOptions } from "../../src/core/interfaces/auth-module-options.interface.js";
import { AuthContextService } from "../../src/core/services/auth-context.service.js";
import type { Workspace } from "../../src/workspace/entities/workspace.entity.js";
import { WorkspaceMember } from "../../src/workspace/entities/workspace-member.entity.js";
import { testRepositories } from "./repositories.fixture.js";

/**
 * Returns entity manager mock that tracks the active session context.
 * @returns Entity manager mock that tracks the active session context.
 */
export function createTestSessionManager() {
  let context: SessionContext = { role: "authenticated" };
  return {
    getSessionContext: vi.fn(() => context),
    clear: vi.fn(),
    setSessionContext: vi.fn((scope: SessionContext) => {
      context = {
        role: scope.role ?? context.role,
        variables: { ...context.variables, ...scope.variables },
      };
    }),
  } as unknown as EntityManager;
}

/**
 * Constructs the real provider with a mock manager for synchronous unit tests.
 * @param em - Entity manager double for this unit test boundary.
 * @param options - Authentication module configuration.
 * @returns Configured AuthContextService instance.
 */
export function createTestAuthContext(
  em?: unknown,
  options: unknown = {},
): AuthContextService {
  const manager = (em ?? {
    getSessionContext: vi.fn(),
    setSessionContext: vi.fn(),
  }) as EntityManager;
  return new AuthContextService(
    testRepositories(manager).workspace,
    testRepositories(manager).session,
    testRepositories(manager).user,
    testRepositories(manager).workspaceMember,
    manager,
    options as AuthModuleOptions,
  );
}
/**
 * Constructs shared credential persistence with its context dependency for synchronous unit tests.
 * @param em - Entity manager double for this unit test boundary.
 * @param options - Authentication module configuration.
 * @returns Configured ApiKeyService instance.
 */
export function createTestApiKeyService(
  em: EntityManager,
  options: AuthModuleOptions = {},
): ApiKeyService {
  return new ApiKeyService(
    testRepositories(em).apiKey,

    em,
    createTestAuthContext(em, options),
  );
}
/**
 * Stages fixture identities without issuing database session changes.
 * @param patch - Identity values to stage for this test.
 */
export function stageIdentity(
  patch: AuthContextPatch & { workspace?: Workspace | null },
): void {
  if (!RequestContext.isActive()) {
    return;
  }
  if ("user" in patch) {
    if (patch.user) {
      RequestContext.set(User, patch.user);
    } else {
      RequestContext.delete(User);
    }
  }
  if ("session" in patch) {
    if (patch.session) {
      RequestContext.set(Session, patch.session);
    } else {
      RequestContext.delete(Session);
    }
  }
  const hasSelectedWorkspace =
    "selectedWorkspace" in patch || "workspace" in patch;
  if (hasSelectedWorkspace) {
    const selectedWorkspace =
      "selectedWorkspace" in patch ? patch.selectedWorkspace : patch.workspace;
    if (selectedWorkspace) {
      RequestContext.set(SELECTED_WORKSPACE, selectedWorkspace);
    } else {
      RequestContext.delete(SELECTED_WORKSPACE);
    }
  }
  if ("member" in patch) {
    if (patch.member) {
      RequestContext.set(WorkspaceMember, patch.member);
    } else {
      RequestContext.delete(WorkspaceMember);
    }
  }
  if ("apiKey" in patch) {
    if (patch.apiKey) {
      RequestContext.set<ApiKeyRecord>(ApiKey, patch.apiKey);
    } else {
      RequestContext.delete(ApiKey);
    }
  }
  invalidateRequestPermissions();
  RequestContext.delete(AuthAbility);
}
