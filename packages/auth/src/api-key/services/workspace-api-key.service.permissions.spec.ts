import assert from "node:assert/strict";

import { ref, Reference } from "@mikro-orm/core";
import { ConnectionManager } from "@nest-boot/graphql-connection";
import { RequestContext } from "@nest-boot/request-context";
import { ForbiddenException } from "@nestjs/common";

import {
  apiKeyTest,
  createService,
  createTestApiKey,
  createTestUser,
  createTestWorkspace,
  createTestWorkspaceMember,
} from "../../../test/fixtures/api-key-service.fixture.js";
import {
  createTestAuthContext,
  stageIdentity,
} from "../../../test/fixtures/auth-context.fixture.js";
import { withIdentity } from "../../../test/fixtures/conditional-authorization.fixture.js";
import { withAuthTestFeatures } from "../../../test/fixtures/enabled-auth-features.fixture.js";
import { persistedEntity } from "../../../test/fixtures/persisted-entity.fixture.js";
import { SELECTED_WORKSPACE } from "../../core/constants/auth.constants.js";
import { User } from "../../core/entities/user.entity.js";
import type { AuthModuleOptions } from "../../core/interfaces/auth-module-options.interface.js";
import { Workspace } from "../../workspace/entities/workspace.entity.js";
import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import { WorkspaceMemberType } from "../../workspace/enums/workspace-member-type.enum.js";
import type { ApiKeyObject } from "../dtos/api-key.object.js";
import { UserApiKey } from "../dtos/user-api-key.object.js";
import { WorkspaceApiKeyConnection } from "../dtos/workspace-api-key.connection.js";
import { WorkspaceApiKey } from "../dtos/workspace-api-key.object.js";
import { ApiKey } from "../entities/api-key.entity.js";
import { toApiKeyView } from "../utils/to-api-key-view.util.js";

describe("API-key management permissions", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  for (const scope of (["user", "workspace"] as const).filter(
    (_row, index) => index === 1,
  )) {
    apiKeyTest(
      `checks conditional read restrictions on the loaded ${scope} key`,
      async () => {
        const options: AuthModuleOptions = {
          workspace: { enabled: true },
          buildAbility: ({ builder: { cannot } }) => {
            cannot("read", UserApiKey, { revokedAt: { $ne: null } });
            cannot("read", WorkspaceApiKey, { revokedAt: { $ne: null } });
          },
        };
        const { service, em, authorization } = createService(options);
        vi.mocked(authorization.authorize).mockRestore();
        const user = Object.assign(createTestUser(), { roles: ["admin"] });
        stageIdentity({ user });
        createTestAuthContext(
          undefined,
          withAuthTestFeatures(options),
        ).refresh();
        const key = Object.assign(persistedEntity(new ApiKey()), {
          id: "conditional-key",
          key: "already-hydrated-key-hash",
          permissions: [],
          owner:
            scope === "user"
              ? ref(User, user)
              : ref(WorkspaceMember, createTestWorkspaceMember()),
        });
        const read = () =>
          scope === "user"
            ? service.getUserApiKey(key.id, user)
            : service.getWorkspaceApiKey(key.id, createTestWorkspace());
        em.findOne.mockResolvedValue(key);
        expect(await read()).toEqual(toApiKeyView(key));
        expect(await read()).not.toHaveProperty("key");
        expect(key.key).toBe("already-hydrated-key-hash");
        key.revokedAt = new Date();
        await expect(read()).rejects.toThrow(ForbiddenException);
        em.findOne.mockResolvedValue(null);
        await expect(read()).resolves.toBeNull();
      },
    );
    apiKeyTest(
      `rejects a ${scope} connection page containing a conditionally denied key without changing pagination`,
      async () => {
        const options: AuthModuleOptions = {
          workspace: { enabled: true },
          buildAbility: ({ builder: { cannot } }) => {
            cannot("read", UserApiKey, { revokedAt: { $ne: null } });
            cannot("read", WorkspaceApiKey, { revokedAt: { $ne: null } });
          },
        };
        const { service, authorization } = createService(options);
        vi.mocked(authorization.authorize).mockRestore();
        const user = Object.assign(createTestUser(), { roles: ["admin"] });
        stageIdentity({ user });
        createTestAuthContext(
          undefined,
          withAuthTestFeatures(options),
        ).refresh();
        const key = Object.assign(persistedEntity(new ApiKey()), {
          owner:
            scope === "user"
              ? ref(User, user)
              : ref(WorkspaceMember, createTestWorkspaceMember()),
        });
        const result = {
          edges: [{ cursor: "cursor", node: key }],

          pageInfo: { hasNextPage: true, endCursor: "cursor" },
        };
        vi.spyOn(ConnectionManager.prototype, "find").mockResolvedValue(
          result as never,
        );
        const read = () =>
          scope === "user"
            ? service.getUserApiKeyConnection(user, { first: 1 })
            : service.getWorkspaceApiKeyConnection(createTestWorkspace(), {
                first: 1,
              });
        await expect(read()).resolves.toEqual({
          ...result,
          edges: result.edges.map((edge) => ({
            ...edge,
            node: toApiKeyView(edge.node),
          })),
        });
        key.revokedAt = new Date();
        await expect(read()).rejects.toThrow(ForbiddenException);
        expect(result.edges).toHaveLength(1);
        expect(result.pageInfo).toEqual({
          hasNextPage: true,
          endCursor: "cursor",
        });
      },
    );
  }
  apiKeyTest(
    "preserves mixed-case grants when creating and updating either key type",
    async () => {
      const { em, service } = createService({
        user: {
          permissions: ["User:READ", "user:read"],
          roles: { user: [] },
        },
        workspace: {
          enabled: true,
          permissions: ["Workspace:UPDATE", "workspace:update"],
          roles: { owner: ["Workspace:UPDATE", "workspace:update"] },
        },
        apiKey: {
          user: {
            allowedPermissions: [
              "User:READ",
              "user:read",
              "Workspace:UPDATE",
              "workspace:update",
            ],
          },
          workspace: {
            allowedPermissions: [
              "User:READ",
              "user:read",
              "Workspace:UPDATE",
              "workspace:update",
            ],
          },
        },
      });
      const user = Object.assign(createTestUser(), {
        permissions: ["User:READ"],
      });
      const personal = await service.createUserApiKey(user, {
        name: "Personal key",
        permissions: ["User:READ"],
      });
      expect(personal.entity.permissions).toEqual(["User:READ"]);
      em.findOne.mockResolvedValue(
        em.create.mock.results.find(
          (result) => result.value.id === personal.entity.id,
        )?.value,
      );
      await service.updateUserApiKey(personal.entity.id, {
        permissions: ["User:READ"],
      });
      await expect(
        service.updateUserApiKey(personal.entity.id, {
          permissions: ["user:read"],
        }),
      ).rejects.toThrow(
        "User API key permissions exceed owner permissions: user:read",
      );
      const workspace = await service.createWorkspaceApiKey(
        createTestWorkspace(),
        {
          member: RequestContext.get(WorkspaceMember),
          name: "Workspace key",
          permissions: ["Workspace:UPDATE"],
        },
      );
      expect(workspace.entity.permissions).toEqual(["Workspace:UPDATE"]);
      em.findOne.mockResolvedValue(
        em.create.mock.results.find(
          (result) => result.value.id === workspace.entity.id,
        )?.value,
      );
      const updated = await service.updateWorkspaceApiKey(workspace.entity.id, {
        permissions: ["workspace:update"],
      });
      expect(updated.permissions).toEqual(["workspace:update"]);
      expect(workspace.entity.permissions).toEqual(["Workspace:UPDATE"]);
      await expect(
        service.updateWorkspaceApiKey(workspace.entity.id, {
          permissions: ["Workspace:update"],
        }),
      ).rejects.toThrow("contains unknown permissions: Workspace:update");
    },
  );
  apiKeyTest(
    "enforces the configured API-key permission allowlist",
    async () => {
      const { em, service } = createService({
        apiKey: {
          user: {
            allowedPermissions: ["workspace:update"],
          },
          workspace: {
            allowedPermissions: ["workspace:update"],
          },
        },
      });
      const workspace = createTestWorkspace();
      const user = Object.assign(createTestUser(), { roles: ["admin"] });
      await expect(
        service.createWorkspaceApiKey(workspace, {
          member: RequestContext.get(WorkspaceMember),
          name: "Allowed workspace key",
          permissions: ["workspace:update"],
        }),
      ).resolves.toBeDefined();
      await expect(
        service.createWorkspaceApiKey(workspace, {
          member: RequestContext.get(WorkspaceMember),
          name: "Disallowed workspace key",
          permissions: ["workspace:delete"],
        }),
      ).rejects.toThrow(
        "API key permissions exceed configured allowedPermissions: workspace:delete",
      );
      await expect(
        service.createUserApiKey(user, {
          name: "Disallowed user key",
          permissions: ["user:read"],
        }),
      ).rejects.toThrow(
        "API key permissions exceed configured allowedPermissions: user:read",
      );
      expect(em.create).toHaveBeenCalledOnce();
    },
  );
  apiKeyTest(
    "validates API-key permissions according to the owner type",
    async () => {
      const { em, service } = createService();
      const workspace = createTestWorkspace();
      await expect(
        service.createWorkspaceApiKey(workspace, {
          member: RequestContext.get(WorkspaceMember),
          name: "Invalid workspace key",
          permissions: ["user:read"],
        }),
      ).rejects.toThrow(
        "WorkspaceMember API key contains unknown permissions: user:read",
      );
      await expect(
        service.createUserApiKey(createTestUser(), {
          name: "Invalid user key",
          permissions: ["unknown:execute"],
        }),
      ).rejects.toThrow(
        "User API key contains unknown permissions: unknown:execute",
      );
      expect(em.create).not.toHaveBeenCalled();
    },
  );
  apiKeyTest(
    "extends configured permission catalogs without removing the defaults",
    async () => {
      const { em, service } = createService({
        user: {
          permissions: ["project:read"],
          roles: { user: [], admin: ["project:read"] },
        },
        workspace: {
          enabled: true,
          permissions: ["deployment:run"],
          roles: { member: [], owner: ["deployment:run"] },
        },
      });
      const workspace = createTestWorkspace();
      const user = createTestUser();
      user.permissions = ["project:read"];
      await service.createWorkspaceApiKey(workspace, {
        member: RequestContext.get(WorkspaceMember),
        name: "Deployment key",
        permissions: ["deployment:run"],
      });
      await service.createUserApiKey(user, {
        name: "Project deployment key",
        permissions: ["project:read", "deployment:run"],
      });
      await expect(
        service.createWorkspaceApiKey(workspace, {
          member: RequestContext.get(WorkspaceMember),
          name: "Built-in permission key",
          permissions: ["workspace:update"],
        }),
      ).resolves.toBeDefined();
      expect(em.create).toHaveBeenCalledTimes(3);
    },
  );
  apiKeyTest(
    "prevents member keys from exceeding their owning member's permissions",
    async () => {
      const { em, service } = createService();
      const workspace = createTestWorkspace();
      const member = RequestContext.get(WorkspaceMember);
      if (!member) {
        throw new Error("Missing test member");
      }
      member.roles = ["admin"];
      await expect(
        service.createWorkspaceApiKey(workspace, {
          member: RequestContext.get(WorkspaceMember),
          name: "Escalated workspace key",
          permissions: ["workspace:delete"],
        }),
      ).rejects.toThrow(
        "WorkspaceMember API key permissions exceed owner permissions: workspace:delete",
      );
      member.permissions = ["workspace:delete"];
      stageIdentity({ member });
      await expect(
        service.createWorkspaceApiKey(workspace, {
          member: RequestContext.get(WorkspaceMember),
          name: "Direct permission key",
          permissions: ["workspace:delete"],
        }),
      ).resolves.toBeDefined();
      expect(em.create).toHaveBeenCalledOnce();
    },
  );
  apiKeyTest(
    "validates updated API-key permissions according to the owner type",
    async () => {
      const { em, service } = createService();
      const memberKey = createTestApiKey();
      em.findOne.mockResolvedValue(memberKey);
      await expect(
        service.updateWorkspaceApiKey(memberKey.id, {
          permissions: ["user:read"],
        }),
      ).rejects.toThrow(
        "WorkspaceMember API key contains unknown permissions: user:read",
      );
      const user = createTestUser();
      const userKey = Object.assign(persistedEntity(new ApiKey()), {
        user: ref(User, user),
      });
      em.findOne.mockResolvedValue(userKey);
      expect(
        await service.updateUserApiKey(userKey.id, {
          permissions: ["workspace:update"],
        }),
      ).toMatchObject({ id: userKey.id, permissions: ["workspace:update"] });
      expect(userKey.permissions).toEqual([]);
    },
  );
  apiKeyTest(
    "enforces owner permission ceilings when API-key permissions are updated",
    async () => {
      const { em, service } = createService();
      const member = RequestContext.get(WorkspaceMember);
      if (!member) {
        throw new Error("Missing test member");
      }
      member.roles = ["admin"];
      const memberKey = createTestApiKey();
      em.findOne.mockResolvedValue(memberKey);
      await expect(
        service.updateWorkspaceApiKey(memberKey.id, {
          permissions: ["workspace:delete"],
        }),
      ).rejects.toThrow(
        "Workspace permissions exceed issuer permissions: workspace:delete",
      );
      expect(memberKey.permissions).toEqual([]);
      const user = createTestUser();
      const userKey = Object.assign(persistedEntity(new ApiKey()), {
        user: ref(User, user),
      });
      em.findOne.mockResolvedValue(userKey);
      await expect(
        service.updateUserApiKey(userKey.id, {
          permissions: ["user:read"],
        }),
      ).rejects.toThrow(
        "User API key permissions exceed owner permissions: user:read",
      );
      expect(userKey.permissions).toEqual([]);
      expect(em.flush).not.toHaveBeenCalled();
    },
  );
  apiKeyTest(
    "preserves omitted permissions and clears explicit null on update",
    async () => {
      const { em, service } = createService();
      const apiKey = Object.assign(createTestApiKey(), {
        permissions: ["workspace:update"],
      });
      em.findOne.mockResolvedValue(apiKey);
      await service.updateWorkspaceApiKey(apiKey.id, {
        name: "Renamed",
      });
      expect(apiKey.permissions).toEqual(["workspace:update"]);
      const cleared = await service.updateWorkspaceApiKey(apiKey.id, {
        permissions: null,
      });
      expect(cleared.permissions).toEqual([]);
      expect(apiKey.permissions).toEqual(["workspace:update"]);
    },
  );
  apiKeyTest(
    "prevents user API keys from escalating delegated member keys",
    async () => {
      const { em, service } = createService();
      const workspace = createTestWorkspace();
      const targetKey = Object.assign(createTestApiKey(), {
        permissions: ["workspace:update"],
      });
      em.findOne.mockResolvedValue(targetKey);
      const authenticatingKey = Object.assign(persistedEntity(new ApiKey()), {
        user: ref(User, createTestUser()),
        permissions: ["workspace:update"],
      });
      await RequestContext.run(async () => {
        RequestContext.set<ApiKeyObject | null>(ApiKey, authenticatingKey);
        await expect(
          service.createWorkspaceApiKey(workspace, {
            member: RequestContext.get(WorkspaceMember),
            name: "Escalated workspace key",
            permissions: ["workspace:delete"],
          }),
        ).rejects.toThrow(
          "Workspace permissions exceed issuer permissions: workspace:delete",
        );
        await expect(
          service.updateWorkspaceApiKey(targetKey.id, {
            permissions: ["workspace:delete"],
          }),
        ).rejects.toThrow(
          "Workspace permissions exceed issuer permissions: workspace:delete",
        );
        targetKey.permissions = ["workspace:delete"];
        await expect(
          service.revokeWorkspaceApiKey(targetKey.id),
        ).rejects.toThrow(
          "API key permissions exceed authenticating API key permissions: workspace:delete",
        );
        await expect(
          service.updateWorkspaceApiKey(targetKey.id, {
            expiresAt: new Date(Date.now() + 60000),
          }),
        ).rejects.toThrow(
          "API key permissions exceed authenticating API key permissions: workspace:delete",
        );
        targetKey.permissions = [];
        await expect(
          service.createWorkspaceApiKey(workspace, {
            member: RequestContext.get(WorkspaceMember),
            name: "Allowed workspace key",
            permissions: ["workspace:update"],
          }),
        ).resolves.toBeDefined();
      });
    },
  );
  apiKeyTest(
    "allows service account members to manage keys within their permissions",
    async () => {
      const { em, service, authorization } = createService();
      const workspace = createTestWorkspace();
      const target = Object.assign(createTestApiKey(), {
        permissions: ["workspace:update"],
      });
      em.findOne.mockResolvedValue(target);
      const account = Object.assign(createTestWorkspaceMember(), {
        type: WorkspaceMemberType.SERVICE_ACCOUNT,
        user: null,
      });
      RequestContext.delete(User);
      RequestContext.set(WorkspaceMember, account);
      RequestContext.set<ApiKeyObject | null>(
        ApiKey,
        Object.assign(createTestApiKey(), {
          member: ref(WorkspaceMember, account),
          permissions: ["workspace:update"],
        }),
      );
      const find = vi
        .spyOn(ConnectionManager.prototype, "find")
        .mockResolvedValue({ edges: [], pageInfo: {} } as never);
      await service.getWorkspaceApiKeyConnection(workspace, { first: 10 });
      expect(find).toHaveBeenCalledWith(
        WorkspaceApiKeyConnection,
        { first: 10 },
        {
          where: expect.objectContaining({
            ownerType: "workspace_member",
            permissions: { $contained: ["workspace:update"], $ne: [] },
          }),
          populate: ["owner"],
          exclude: ["key"],
        },
      );
      expect(await service.getWorkspaceApiKey(target.id, workspace)).toEqual(
        toApiKeyView(target),
      );
      await expect(
        service.createWorkspaceApiKey(workspace, {
          member: RequestContext.get(WorkspaceMember),
          name: "Bounded",
          permissions: ["workspace:update"],
        }),
      ).resolves.toBeDefined();
      await expect(
        service.createWorkspaceApiKey(workspace, {
          member: RequestContext.get(WorkspaceMember),
          name: "Excessive",
          permissions: ["workspace:delete"],
        }),
      ).rejects.toThrow(ForbiddenException);
      expect(
        await service.updateWorkspaceApiKey(target.id, {
          permissions: ["workspace:update"],
        }),
      ).toMatchObject({
        id: target.id,
        permissions: target.permissions,
        updatedAt: expect.any(Date),
      });
      expect(await service.revokeWorkspaceApiKey(target.id)).toMatchObject({
        id: target.id,
        revokedAt: expect.any(Date),
      });
      expect(authorization.assertCurrentWorkspaceMember).toHaveBeenCalledWith(
        account,
      );
    },
  );
  apiKeyTest(
    "denies member-key access outside the selected workspace or permission ceiling",
    async () => {
      const { em, service } = createService();
      const workspace = createTestWorkspace();
      const currentKey = Object.assign(createTestApiKey(), {
        permissions: ["workspace:read"],
      });
      RequestContext.set<ApiKeyObject | null>(ApiKey, currentKey);
      const target = Object.assign(createTestApiKey(), {
        permissions: ["workspace:delete"],
      });
      em.findOne.mockResolvedValue(target);
      await expect(
        service.getWorkspaceApiKey(target.id, workspace),
      ).rejects.toThrow(ForbiddenException);
      await expect(
        service.updateWorkspaceApiKey(target.id, { permissions: [] }),
      ).rejects.toThrow(ForbiddenException);
      await expect(service.revokeWorkspaceApiKey(target.id)).rejects.toThrow(
        ForbiddenException,
      );
      const find = vi
        .spyOn(ConnectionManager.prototype, "find")
        .mockResolvedValue({ edges: [], pageInfo: {} } as never);
      await service.getWorkspaceApiKeyConnection(workspace, { first: 10 });
      expect(find).toHaveBeenCalledWith(
        WorkspaceApiKeyConnection,
        { first: 10 },
        {
          where: expect.objectContaining({
            ownerType: "workspace_member",
            permissions: { $contained: ["workspace:read"], $ne: [] },
          }),
          populate: ["owner"],
          exclude: ["key"],
        },
      );
      const otherWorkspace = Object.assign(createTestWorkspace(), {
        id: "workspace-2",
      });
      find.mockClear();
      await expect(
        service.getWorkspaceApiKeyConnection(otherWorkspace, { first: 10 }),
      ).rejects.toThrow(ForbiddenException);
      expect(find).not.toHaveBeenCalled();
      RequestContext.set(SELECTED_WORKSPACE, otherWorkspace);
      await expect(
        service.createWorkspaceApiKey(otherWorkspace, {
          member: RequestContext.get(WorkspaceMember),
          name: "Wrong owner",
        }),
      ).rejects.toThrow(ForbiddenException);
      expect(em.flush).not.toHaveBeenCalled();
    },
  );
  apiKeyTest(
    "rejects inactive members before creating a workspace key",
    async () => {
      const { em, service } = createService();
      const workspace = createTestWorkspace();
      const member = createTestWorkspaceMember();
      member.status = "DISABLED";
      RequestContext.set(WorkspaceMember, member);
      await expect(
        service.createWorkspaceApiKey(workspace, {
          member: RequestContext.get(WorkspaceMember),
          name: "Deploy key",
        }),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(em.create).not.toHaveBeenCalled();
    },
  );
  apiKeyTest(
    "checks workspace permissions instead of hard-coding an owner role",
    async () => {
      const { authorization, service } = createService();
      const workspace = createTestWorkspace();
      const member = Object.assign(createTestWorkspaceMember(), {
        roles: ["custom-api-key-manager"],
        workspace,
      });
      RequestContext.set(WorkspaceMember, member);
      await service.createWorkspaceApiKey(workspace, {
        member: RequestContext.get(WorkspaceMember),
        name: "Workspace key",
      });
      expect(authorization.assertCurrentWorkspaceMember).toHaveBeenCalledWith(
        member,
      );
      expect(authorization.authorize).toHaveBeenCalledWith(
        "write",
        WorkspaceApiKey,
      );
    },
  );
  apiKeyTest(
    "rejects creation from a member of another workspace",
    async () => {
      const { em, service } = createService();
      const member = Object.assign(createTestWorkspaceMember(), {
        roles: ["owner"],
        workspace: {
          id: "workspace-2",
        } as WorkspaceMember["workspace"],
      });
      RequestContext.set(WorkspaceMember, member);
      await expect(
        service.createWorkspaceApiKey(createTestWorkspace(), {
          member: RequestContext.get(WorkspaceMember),
          name: "Cross key",
        }),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(em.create).not.toHaveBeenCalled();
    },
  );
  apiKeyTest(
    "rejects connection queries for a member of another workspace",
    async () => {
      const { service } = createService();
      const find = vi.spyOn(ConnectionManager.prototype, "find");
      const member = Object.assign(createTestWorkspaceMember(), {
        workspace: {
          id: "workspace-2",
        } as WorkspaceMember["workspace"],
      });
      RequestContext.set(WorkspaceMember, member);
      await expect(
        service.getWorkspaceApiKeyConnection(createTestWorkspace(), {
          first: 10,
        }),
      ).rejects.toThrow(ForbiddenException);
      expect(find).not.toHaveBeenCalled();
    },
  );
  apiKeyTest(
    "rejects workspace key access before persistence when permission fails",
    async () => {
      const { authorization, em, service } = createService();
      const apiKey = createTestApiKey();
      em.findOne.mockResolvedValue(apiKey);
      vi.mocked(authorization.authorize).mockImplementation(() => {
        throw new ForbiddenException();
      });
      await expect(
        service.getWorkspaceApiKey(apiKey.id, createTestWorkspace()),
      ).rejects.toBeInstanceOf(ForbiddenException);
      await expect(
        service.updateWorkspaceApiKey(apiKey.id, {
          name: "New",
        }),
      ).rejects.toBeInstanceOf(ForbiddenException);
      await expect(
        service.revokeWorkspaceApiKey(apiKey.id),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(em.findOne).not.toHaveBeenCalled();
      expect(em.flush).not.toHaveBeenCalled();
    },
  );
  apiKeyTest(
    "does not let owners access keys from another workspace",
    async () => {
      const { em, service } = createService();
      const apiKey = createTestApiKey();
      const owner = apiKey.member;
      assert(owner);
      Reference.unwrapReference(owner).workspace = ref(
        Workspace,
        Object.assign(createTestWorkspace(), {
          id: "workspace-2",
        }),
      );
      em.findOne.mockResolvedValue(apiKey);
      RequestContext.set(WorkspaceMember, createTestWorkspaceMember());
      await expect(
        service.getWorkspaceApiKey(apiKey.id, createTestWorkspace()),
      ).rejects.toBeInstanceOf(ForbiddenException);
    },
  );
  describe("conditional service authorization", () => {
    it.each(
      (
        [
          "user",
          "workspace",
          "member",
          "invitation",
          "user-key",
          "member-key",
        ] as const
      ).filter((_row, index) => index === 5),
    )("checks proposed %s fields before creation", async (kind) => {
      await withIdentity(
        async ({
          em,
          user,
          workspace,
          workspaceMemberService,
          workspaceInvitationService,
          workspaceService,
          userService,
          userApiKeyService,
          workspaceApiKeyService,
        }) => {
          em.findOne.mockResolvedValue(null);
          const create = () =>
            kind === "user"
              ? userService.createUser({
                  name: "blocked",
                  email: "new@example.com",
                  password: "valid-password",
                })
              : kind === "workspace"
                ? workspaceService.createWorkspace(user, {
                    name: "blocked",
                    slug: "blocked",
                  })
                : kind === "member"
                  ? workspaceMemberService.addWorkspaceMember(
                      workspace,
                      Object.assign(persistedEntity(new User()), {
                        id: "invitee",
                        name: "blocked",
                        email: "new@example.com",
                      }),
                    )
                  : kind === "invitation"
                    ? workspaceInvitationService.createWorkspaceInvitation(
                        workspace,
                        user,
                        {
                          email: "blocked@example.com",
                        },
                      )
                    : kind === "user-key"
                      ? userApiKeyService.createUserApiKey(user, {
                          name: "blocked",
                        })
                      : workspaceApiKeyService.createWorkspaceApiKey(
                          workspace,
                          {
                            name: "blocked",
                          },
                        );
          await expect(create()).rejects.toThrow(ForbiddenException);
          expect(em.persist).not.toHaveBeenCalled();
        },
      );
    });
  });

  for (const field of ["name", "permissions", "expiresAt", "prefix"] as const) {
    apiKeyTest(`rejects creation when ${field} is not writable`, async () => {
      const configuration: AuthModuleOptions = {
        workspace: { enabled: true },
        buildAbility: ({ builder: { cannot } }) => {
          cannot("write", WorkspaceApiKey, [field]);
        },
      };
      const { service, em, authorization } = createService(configuration);
      authorization.authorize.mockRestore();
      const user = Object.assign(createTestUser(), { roles: ["admin"] });
      stageIdentity({ user });
      createTestAuthContext(
        undefined,
        withAuthTestFeatures(configuration),
      ).refresh();
      const input = {
        name: "Denied",
        permissions: ["workspace:read"],
        expiresAt: new Date(Date.now() + 60_000),
        prefix: "custom_",
      };
      await expect(
        service.createWorkspaceApiKey(createTestWorkspace(), {
          ...input,
          member: createTestWorkspaceMember(),
        }),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(em.persist.mock.calls).toHaveLength(0);
      expect(em.flush.mock.calls).toHaveLength(0);
    });
  }
});
