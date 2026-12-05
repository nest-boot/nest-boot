import { IS_PUBLIC_KEY, Public } from "@nest-boot/common";

import { AuthApiKey } from "./api-key/decorators/auth-api-key.decorator.js";
import { WorkspaceApiKey } from "./api-key/dtos/workspace-api-key.object.js";
import { UserApiKeyService } from "./api-key/services/user-api-key.service.js";
import { WorkspaceApiKeyService } from "./api-key/services/workspace-api-key.service.js";
import { AuthModule } from "./auth.module.js";
import { AuthCoreModule } from "./auth-core.module.js";
import { AuthAbility } from "./common/auth.ability.js";
import { GuardAuthorize } from "./common/decorators/guard-authorize.decorator.js";
import { PostAuthorize } from "./common/decorators/post-authorize.decorator.js";
import { PreAuthorize } from "./common/decorators/pre-authorize.decorator.js";
import { authorize } from "./common/utils/authorize.util.js";
import { can } from "./common/utils/can.util.js";
import { getAuthAbility } from "./common/utils/get-auth-ability.util.js";
import { Account } from "./core/entities/account.entity.js";
import { Session } from "./core/entities/session.entity.js";
import { User } from "./core/entities/user.entity.js";
import { Verification } from "./core/entities/verification.entity.js";
import { AuthGuard } from "./core/guards/auth.guard.js";
import { AuthMiddleware } from "./core/middlewares/auth.middleware.js";
import { AccountService } from "./core/services/account.service.js";
import { AuthService } from "./core/services/auth.service.js";
import { SessionService } from "./core/services/session.service.js";
import { UserService } from "./core/services/user.service.js";
import * as publicApi from "./index.js";
import { AuthWorkspaceMember } from "./workspace/decorators/auth-workspace-member.decorator.js";
import { SelectedWorkspace } from "./workspace/decorators/selected-workspace.decorator.js";
import { Workspace } from "./workspace/entities/workspace.entity.js";
import { WorkspaceInvitation } from "./workspace/entities/workspace-invitation.entity.js";
import { WorkspaceMember } from "./workspace/entities/workspace-member.entity.js";
import { WorkspaceService } from "./workspace/services/workspace.service.js";
import { WorkspaceInvitationService } from "./workspace/services/workspace-invitation.service.js";
import { WorkspaceMemberService } from "./workspace/services/workspace-member.service.js";

vi.mock("better-auth", async (importOriginal) => ({
  betterAuth: vi.fn(),
  getBaseURL: (await importOriginal<typeof import("better-auth")>()).getBaseURL,
}));

vi.mock("better-auth/node", () => ({
  toNodeHandler: vi.fn(),
}));

vi.mock("better-auth/plugins", () => ({
  genericOAuth: vi.fn(),
}));

vi.mock("./core/adapters/utils/mikro-orm-adapter.util.js", () => ({
  mikroOrmAdapter: vi.fn(),
}));

describe("public API", () => {
  it("registers and exports AccountService through AuthModule", () => {
    expect(publicApi.AccountService).toBe(AccountService);
    expect(Reflect.getMetadata("exports", AuthModule)).toContain(
      AuthCoreModule,
    );
    expect(Reflect.getMetadata("providers", AuthCoreModule)).toContain(
      AccountService,
    );
    expect(Reflect.getMetadata("exports", AuthCoreModule)).toContain(
      AccountService,
    );
  });

  it("exports the member and invitation permission catalog", () => {
    expect(publicApi.DEFAULT_WORKSPACE_PERMISSIONS).toEqual(
      expect.arrayContaining([
        "workspace-member:read",
        "workspace-member:write",
        "workspace-member:set-roles",
        "workspace-member:set-permissions",
        "workspace-member:invite",
      ]),
    );
  });

  it("owns all concrete auth entities and connection types", () => {
    const names = [
      "User",
      "Account",
      "Session",
      "Verification",
      "Workspace",
      "WorkspaceMember",
      "WorkspaceInvitation",
      "ApiKey",
      "SystemAccount",
    ] as const;
    const concrete = [
      ...publicApi.entities,
      ...publicApi.workspaceEntities,
    ].filter((entity) => typeof entity === "function" || !entity.meta.abstract);
    expect(concrete).toHaveLength(names.length);
    for (const name of names) {
      expect(
        concrete.map((entity) =>
          typeof entity === "function" ? entity : entity.class,
        ),
      ).toContain(publicApi[name]);
      if (name !== "Verification" && name !== "ApiKey") {
        expect(publicApi).toHaveProperty(`${name}Connection`);
      }
    }
  });

  it("exports the GraphQL resolvers and DTOs", () => {
    for (const name of [
      "AuthResolver",
      "UserResolver",
      "SessionResolver",
      "WorkspaceApiKeyResolver",
      "WorkspaceResolver",
      "WorkspaceMemberResolver",
      "WorkspaceInvitationResolver",
      "SetWorkspaceMemberRolesInput",
      "CreateUserPayload",
      "UpdateUserPayload",
      "SetUserPermissionsPayload",
      "SetUserRolesPayload",
      "BanUserPayload",
      "UnbanUserPayload",
      "AcceptWorkspaceInvitationPayload",
      "SignUpPayload",
      "AuthSignInInput",
      "AuthSignInResultType",
      "CreateUserInput",
      "CreateWorkspacePayload",
      "DeleteWorkspacePayload",
      "DeleteUserPayload",
      "RemoveWorkspaceMemberPayload",
      "LeaveWorkspacePayload",
    ]) {
      expect(publicApi).toHaveProperty(name);
    }
  });

  it("exports public modules, services, decorators, and entities while keeping internal helpers private", () => {
    expect(publicApi.AuthModule).toBe(AuthModule);
    expect(publicApi.AuthService).toBe(AuthService);
    expect(publicApi.UserService).toBe(UserService);
    expect(publicApi.SessionService).toBe(SessionService);
    expect(publicApi.UserApiKeyService).toBe(UserApiKeyService);
    expect(publicApi.WorkspaceApiKeyService).toBe(WorkspaceApiKeyService);
    expect(publicApi.WorkspaceService).toBe(WorkspaceService);
    expect(publicApi.WorkspaceMemberService).toBe(WorkspaceMemberService);
    expect(publicApi.WorkspaceInvitationService).toBe(
      WorkspaceInvitationService,
    );
    expect(publicApi.AuthGuard).toBe(AuthGuard);
    expect(publicApi.AuthMiddleware).toBe(AuthMiddleware);
    expect(publicApi.IS_PUBLIC_KEY).toBe(IS_PUBLIC_KEY);
    expect(publicApi.Public).toBe(Public);
    expect(publicApi.GuardAuthorize).toBe(GuardAuthorize);
    expect(publicApi.PreAuthorize).toBe(PreAuthorize);
    expect(publicApi.PostAuthorize).toBe(PostAuthorize);
    expect(publicApi.AuthApiKey).toBe(AuthApiKey);
    expect(publicApi.SelectedWorkspace).toBe(SelectedWorkspace);
    expect(publicApi.AuthWorkspaceMember).toBe(AuthWorkspaceMember);
    for (const name of ["AuthSession", "AuthUser"]) {
      expect(publicApi).toHaveProperty(name);
    }
    expect(publicApi.Account).toBe(Account);
    expect(publicApi.WorkspaceApiKey).toBe(WorkspaceApiKey);
    expect(publicApi.Session).toBe(Session);
    expect(publicApi.User).toBe(User);
    expect(publicApi.Verification).toBe(Verification);
    expect(publicApi.Workspace).toBe(Workspace);
    expect(publicApi.WorkspaceInvitation).toBe(WorkspaceInvitation);
    expect(publicApi.WorkspaceMember).toBe(WorkspaceMember);
    expect(publicApi.AuthAbility).toBe(AuthAbility);
    expect(publicApi.can).toBe(can);
    expect(publicApi.getAuthAbility).toBe(getAuthAbility);
    expect(publicApi.authorize).toBe(authorize);

    for (const internalName of [
      "AuthContext",
      "AuthContextManager",
      "AuthContextService",
      "Can",
      "PRE_AUTHORIZE_METADATA",
      "POST_AUTHORIZE_METADATA",
      "GUARD_AUTHORIZE_METADATA",
      "runWithAbility",
    ]) {
      expect(publicApi).not.toHaveProperty(internalName);
    }
  });
});
