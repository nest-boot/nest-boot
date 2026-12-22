import { EntityManager } from "@mikro-orm/core";
import { HashService } from "@nest-boot/hash";
import { RequestContext } from "@nest-boot/request-context";
import { Test } from "@nestjs/testing";

import { adminProviders } from "../../src/admin/admin.providers.js";
import { apiKeyProviders } from "../../src/api-key/api-key.providers.js";
import { ApiKeyService } from "../../src/api-key/services/api-key.service.js";
import { UserApiKeyService } from "../../src/api-key/services/user-api-key.service.js";
import { WorkspaceApiKeyService } from "../../src/api-key/services/workspace-api-key.service.js";
import { MODULE_OPTIONS_TOKEN } from "../../src/auth.constants.js";
import { AuthAbility } from "../../src/common/auth.ability.js";
import { authServiceProviders } from "../../src/core/auth-service.providers.js";
import {
  AUTH_TOKEN,
  SELECTED_WORKSPACE,
} from "../../src/core/constants/auth.constants.js";
import { User } from "../../src/core/entities/user.entity.js";
import type { AuthModuleOptions } from "../../src/core/interfaces/auth-module-options.interface.js";
import { AuthContextService } from "../../src/core/services/auth-context.service.js";
import { SessionService } from "../../src/core/services/session.service.js";
import { UserService } from "../../src/core/services/user.service.js";
import { UserDeletionService } from "../../src/core/services/user-deletion.service.js";
import { Workspace } from "../../src/workspace/entities/workspace.entity.js";
import { WorkspaceMember } from "../../src/workspace/entities/workspace-member.entity.js";
import { WorkspaceService } from "../../src/workspace/services/workspace.service.js";
import { WorkspaceInvitationService } from "../../src/workspace/services/workspace-invitation.service.js";
import { WorkspaceMemberService } from "../../src/workspace/services/workspace-member.service.js";
import { mockAuthorization } from "../mock-authorization.js";
import { persistedEntity } from "./persisted-entity.fixture.js";
import { testRepositoryProviders } from "./repositories.fixture.js";
import { createWorkspaceMockManager } from "./workspace-service.fixture.js";

/**
 * Isolated identity, persistence mocks, and DI-resolved services for conditional authorization tests.
 */
export interface ConditionalAuthorizationContext {
  authorization: ReturnType<typeof mockAuthorization>;
  em: ReturnType<typeof createWorkspaceMockManager>;
  user: User;
  workspace: Workspace;
  workspaceService: WorkspaceService;
  workspaceMemberService: WorkspaceMemberService;
  workspaceInvitationService: WorkspaceInvitationService;
  userService: UserService;
  sessionService: SessionService;
  userApiKeyService: UserApiKeyService;
  workspaceApiKeyService: WorkspaceApiKeyService;
}

/**
 * Runs a test with the fixture's user and workspace identity against a Nest testing container.
 * @param callback - Work to execute in the supplied context.
 */
export async function withIdentity(
  callback: (context: ConditionalAuthorizationContext) => void | Promise<void>,
) {
  const { moduleRef, data } = await createFixture();
  try {
    await RequestContext.run(
      async () => {
        RequestContext.set(User, data.user);
        RequestContext.set(SELECTED_WORKSPACE, data.workspace);
        RequestContext.set(
          WorkspaceMember,
          Object.assign(persistedEntity(new WorkspaceMember()), {
            id: "member",
            user: data.user,
            workspace: data.workspace,
            status: "ACTIVE",
          }),
        );
        const rules = [
          { action: "manage", subject: "all" },
          {
            action: ["read", "write", "update", "revoke"],
            subject: [
              "User",
              "Workspace",
              "WorkspaceMember",
              "WorkspaceInvitation",
              "Session",
            ],
            inverted: true,
            conditions: { id: "blocked" },
          },
          {
            action: ["create", "write"],
            subject: [
              "User",
              "Workspace",
              "WorkspaceMember",
              "UserApiKey",
              "WorkspaceApiKey",
            ],
            inverted: true,
            conditions: { name: "blocked" },
          },
          {
            action: "write",
            subject: "WorkspaceInvitation",
            inverted: true,
            conditions: { email: "blocked@example.com" },
          },
        ];
        RequestContext.set(AuthAbility, new AuthAbility(rules));
        await callback(data);
      },
      { type: "test" },
    );
  } finally {
    await moduleRef.close();
  }
}

/**
 * Compiles a Nest testing module with mocked repositories and resolves the service graph.
 * @returns Compiled module reference and test context.
 */
async function createFixture() {
  const em = createWorkspaceMockManager();
  const authorization = mockAuthorization();
  authorization.assertCanGrantPermissions.mockRestore();
  authorization.authorize.mockRestore();
  authorization.can.mockRestore();
  authorization.getAuthAbility.mockRestore();
  const query = {
    select: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    toRaw: vi.fn(),
  };
  Object.assign(em, { createQueryBuilder: vi.fn(() => query) });
  const options: AuthModuleOptions = {
    features: {
      workspace: { enabled: true },
      apiKey: {
        user: { enabled: true },
        workspace: { enabled: true },
      },
    },
  };
  const moduleRef = await Test.createTestingModule({
    providers: [
      ...testRepositoryProviders(em),
      ...authServiceProviders,
      ...adminProviders,
      ...apiKeyProviders,
      AuthContextService,
      ApiKeyService,
      { provide: EntityManager, useValue: em },
      { provide: MODULE_OPTIONS_TOKEN, useValue: options },
      { provide: AUTH_TOKEN, useValue: {} },
      { provide: HashService, useValue: {} },
      { provide: UserDeletionService, useValue: {} },
    ],
  }).compile();
  const user = Object.assign(persistedEntity(new User()), {
    id: "actor",
    name: "Actor",
    email: "actor@example.com",
    roles: ["admin"],
  });
  const workspace = Object.assign(persistedEntity(new Workspace()), {
    id: "workspace",
  });
  const data: ConditionalAuthorizationContext = {
    authorization,
    em,
    user,
    workspace,
    workspaceService: moduleRef.get(WorkspaceService),
    workspaceMemberService: moduleRef.get(WorkspaceMemberService),
    workspaceInvitationService: moduleRef.get(WorkspaceInvitationService),
    userService: moduleRef.get(UserService),
    sessionService: moduleRef.get(SessionService),
    userApiKeyService: moduleRef.get(UserApiKeyService),
    workspaceApiKeyService: moduleRef.get(WorkspaceApiKeyService),
  };
  return { moduleRef, data };
}
