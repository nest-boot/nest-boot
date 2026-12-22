import { EntityManager } from "@mikro-orm/core";
import type { Mocked } from "vitest";

import { User } from "../../src/core/entities/user.entity.js";
import type { AuthModuleOptions } from "../../src/core/interfaces/auth-module-options.interface.js";
import { Workspace } from "../../src/workspace/entities/workspace.entity.js";
import { WorkspaceInvitation } from "../../src/workspace/entities/workspace-invitation.entity.js";
import { WorkspaceMember } from "../../src/workspace/entities/workspace-member.entity.js";
import { WorkspaceService } from "../../src/workspace/services/workspace.service.js";
import { mockAuthorization } from "../mock-authorization.js";
import { createTestAuthContext } from "./auth-context.fixture.js";
import {
  createTestWorkspaceInvitationService,
  createTestWorkspaceMemberService,
} from "./management-services.fixture.js";
import { persistedEntity } from "./persisted-entity.fixture.js";
import { testRepositories } from "./repositories.fixture.js";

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
 * Returns member fixture with deterministic identifiers.
 * @returns WorkspaceMember fixture with deterministic identifiers.
 */
export function createTestWorkspaceMember(): WorkspaceMember {
  return Object.assign(persistedEntity(new WorkspaceMember()), {
    id: "member-1",
    roles: ["member"],
    type: "USER" as const,
    status: "ACTIVE" as const,
    workspace: {
      id: "workspace-1",
    } as WorkspaceMember["workspace"],
  });
}

/**
 * Returns user fixture with deterministic identifiers.
 * @returns User fixture with deterministic identifiers.
 */
export function createTestUser(): User {
  return persistedEntity(new User());
}

/**
 * Returns invitation fixture with deterministic identifiers.
 * @returns WorkspaceInvitation fixture with deterministic identifiers.
 */
export function createTestWorkspaceInvitation(): WorkspaceInvitation {
  return Object.assign(persistedEntity(new WorkspaceInvitation()), {
    id: "invitation-1",
    workspace: {
      id: "workspace-1",
    } as WorkspaceInvitation["workspace"],
  });
}

/**
 * Creates a standalone mocked EntityManager for pure unit tests.
 * @returns Mocked EntityManager double.
 */
export function createWorkspaceMockManager(): Mocked<EntityManager> {
  const em = {
    clear: vi.fn(),
    setSessionContext: vi.fn(),
    getContext: vi.fn().mockReturnThis(),
    getSessionContext:
      vi.fn<() => import("@mikro-orm/core").SessionContext | undefined>(),
    isInTransaction: vi.fn(() => false),
    fork: vi.fn(),
    assign: vi.fn((entity, data, options?: { ignoreUndefined?: boolean }) =>
      Object.assign(
        entity,
        options?.ignoreUndefined
          ? Object.fromEntries(
              Object.entries(data).filter(([, value]) => value !== undefined),
            )
          : data,
      ),
    ),
    create: vi.fn((Entity, data) => {
      const entity = Object.assign(new Entity(), data);
      if (entity instanceof WorkspaceMember && entity.type === undefined) {
        entity.type = entity.user ? "USER" : "SERVICE_ACCOUNT";
      }
      return entity;
    }),
    find: vi.fn(),
    findOne: vi.fn(),
    populate: vi.fn().mockImplementation((entity) => Promise.resolve(entity)),
    flush: vi.fn(),
    lock: vi.fn(),
    nativeUpdate: vi.fn(),
    nativeDelete: vi.fn(),
    persist: vi.fn(),
    refreshOrFail: vi.fn((entity) => Promise.resolve(entity)),
    remove: vi.fn(),
    transactional: vi.fn(),
  } as unknown as Mocked<EntityManager>;
  em.persist.mockReturnValue(em);
  em.remove.mockReturnValue(em);
  em.nativeUpdate.mockResolvedValue(1);
  em.nativeDelete.mockResolvedValue(1);
  em.transactional.mockImplementation(async (callback) => await callback(em));
  return em;
}

/**
 * Returns workspace and member services with their persistence and authorization mocks for synchronous unit tests.
 * @param workspace - Workspace role and permission configuration for the fixture.
 * @returns Workspace and member services with their persistence and authorization mocks.
 */
export function createWorkspaceServices(
  workspace: NonNullable<AuthModuleOptions["workspace"]> &
    Partial<NonNullable<AuthModuleOptions["features"]>["workspace"]> &
    Pick<AuthModuleOptions, "buildAbility"> = {},
) {
  const em = createWorkspaceMockManager();
  const { sendWorkspaceInvitationEmail, buildAbility, ...catalog } = workspace;
  const options: AuthModuleOptions = {
    features: { workspace: { enabled: true, ...catalog } },
    workspace: { sendWorkspaceInvitationEmail },
    buildAbility,
  };
  const authorization = mockAuthorization();
  const authContext = createTestAuthContext(em, options);
  return {
    authorization,
    em,
    workspaceService: new WorkspaceService(
      testRepositories(em).workspace,
      testRepositories(em).workspaceMember,
      em,
      options,
      authContext,
    ),
    workspaceMemberService: createTestWorkspaceMemberService(
      em,
      options,
      authContext,
    ),
    workspaceInvitationService: createTestWorkspaceInvitationService(
      em,
      options,
    ),
  };
}
