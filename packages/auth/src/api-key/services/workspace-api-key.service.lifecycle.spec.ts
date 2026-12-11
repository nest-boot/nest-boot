import { ref } from "@mikro-orm/core";
import { RequestContext } from "@nest-boot/request-context";
import { BadRequestException, ForbiddenException } from "@nestjs/common";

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
import { withAuthTestFeatures } from "../../../test/fixtures/enabled-auth-features.fixture.js";
import { persistedEntity } from "../../../test/fixtures/persisted-entity.fixture.js";
import { mockRlsContext } from "../../../test/mock-rls-context.js";
import { AuthAbility } from "../../common/auth.ability.js";
import { SELECTED_WORKSPACE } from "../../core/constants/auth.constants.js";
import { User } from "../../core/entities/user.entity.js";
import type { AuthModuleOptions } from "../../core/interfaces/auth-module-options.interface.js";
import { Workspace } from "../../workspace/entities/workspace.entity.js";
import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import type { ApiKeyObject } from "../dtos/api-key.object.js";
import { UserApiKey } from "../dtos/user-api-key.object.js";
import { WorkspaceApiKey } from "../dtos/workspace-api-key.object.js";
import { ApiKey } from "../entities/api-key.entity.js";
import { toApiKeyView } from "../utils/to-api-key-view.util.js";

describe("API-key management lifecycle", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  apiKeyTest(
    "does not revoke a user credential when a workspace key has the same ID",
    async () => {
      const { service, em } = createService();
      const user = createTestUser();
      const active = Object.assign(persistedEntity(new ApiKey()), {
        id: "same-id",
        user: ref(User, user),
        permissions: ["workspace:update"],
      });
      const target = Object.assign(createTestApiKey(), {
        id: active.id,
        permissions: ["workspace:update"],
      });
      const ability = new AuthAbility();
      RequestContext.set(User, user);
      RequestContext.set<ApiKeyObject | null>(ApiKey, active);
      RequestContext.set(AuthAbility, ability);
      em.findOne.mockResolvedValue(target);
      em.isInTransaction.mockReturnValue(true);
      mockRlsContext(em);
      await service.revokeWorkspaceApiKey(target.id);
      expect(target.lastUsedAt).toBeNull();
      expect(RequestContext.get(ApiKey)).toBe(active);
      expect(RequestContext.get(User)).toBe(user);
      expect(RequestContext.get(AuthAbility)).toBe(ability);
      expect(em.setSessionContext).not.toHaveBeenCalled();
    },
  );
  for (const scope of (["user", "workspace"] as const).filter(
    (_row, index) => index === 1,
  )) {
    for (const reason of ["catalog", "owner"] as const) {
      apiKeyTest(
        `allows renaming and revoking an active ${scope} key with stale ${reason} grants without weakening its grants`,
        async () => {
          const options: AuthModuleOptions =
            reason === "catalog"
              ? {
                  features: { workspace: true },
                  apiKey: {
                    user: { allowedPermissions: ["user-api-key:write"] },
                    workspace: {
                      allowedPermissions: ["workspace-api-key:write"],
                    },
                  },
                }
              : { features: { workspace: true } };
          const { service, em, authorization, writeQuery } =
            createService(options);
          vi.mocked(authorization.authorize).mockRestore();
          const user = Object.assign(createTestUser(), {
            roles: [reason === "owner" ? "user" : "admin"],
            permissions: ["user-api-key:write"],
          });
          const member = Object.assign(createTestWorkspaceMember(), {
            roles: [reason === "owner" ? "member" : "owner"],
            permissions: ["workspace-api-key:write"],
          });
          stageIdentity({ user, member });
          createTestAuthContext(
            undefined,
            withAuthTestFeatures(options),
          ).refresh();
          const permissions = [
            scope === "user" ? "user:read" : "workspace:delete",
          ];
          const key = Object.assign(persistedEntity(new ApiKey()), {
            id: "stale-key",
            permissions,
            owner:
              scope === "user"
                ? ref(User, user)
                : ref(WorkspaceMember, createTestWorkspaceMember()),
          });
          em.findOne.mockResolvedValue(key);
          const update =
            scope === "user"
              ? service.updateUserApiKey
              : service.updateWorkspaceApiKey;
          const revoke =
            scope === "user"
              ? service.revokeUserApiKey
              : service.revokeWorkspaceApiKey;
          await expect(
            update(key.id, { name: "Active rename" }),
          ).resolves.toMatchObject({ name: "Active rename" });
          await expect(
            update(key.id, { expiresAt: new Date(Date.now() + 60000) }),
          ).rejects.toThrow();
          await expect(update(key.id, { permissions })).rejects.toThrow();
          const revoked = await revoke(key.id);
          expect(revoked).toMatchObject({
            id: key.id,
            permissions,
            revokedAt: expect.any(Date),
          });
          expect(key.revokedAt).toBeNull();
          em.findOne.mockResolvedValue(
            Object.assign(persistedEntity(new ApiKey()), key, {
              revokedAt: revoked.revokedAt,
              updatedAt: revoked.updatedAt,
            }),
          );
          expect(key.permissions).toEqual(permissions);
          await expect(
            update(key.id, { name: "Post-revoke rename" }),
          ).rejects.toThrow("API key is revoked");
          expect(writeQuery.execute).toHaveBeenCalledTimes(2);
          expect(em.flush).not.toHaveBeenCalled();
        },
      );
    }
    apiKeyTest(
      `rejects missing ${scope} keys and invalid expiration changes without persistence`,
      async () => {
        const { em, service, writeQuery } = createService();
        const user = createTestUser();
        RequestContext.set(User, user);
        const key =
          scope === "user"
            ? Object.assign(persistedEntity(new ApiKey()), {
                id: "key",
                user: ref(User, user),
                name: "Original",
                permissions: [],
                expiresAt: new Date(Date.now() + 60000),
              })
            : createTestApiKey();
        const update = (input: { expiresAt?: Date | null; name?: string }) =>
          scope === "user"
            ? service.updateUserApiKey(key.id, input)
            : service.updateWorkspaceApiKey(key.id, input);
        const revoke = () =>
          scope === "user"
            ? service.revokeUserApiKey(key.id)
            : service.revokeWorkspaceApiKey(key.id);
        em.findOne.mockResolvedValue(null);
        await expect(update({ name: "Missing" })).rejects.toThrow(
          "API key not found",
        );
        await expect(revoke()).rejects.toThrow("API key not found");
        em.findOne.mockResolvedValue(key);
        const original = { name: key.name, expiresAt: key.expiresAt };
        await expect(
          update({ name: "Must not change", expiresAt: new Date(0) }),
        ).rejects.toThrow("expiration must be in the future");
        await expect(
          scope === "user"
            ? service.createUserApiKey(user, {
                name: "Expired",
                expiresAt: new Date(0),
              })
            : service.createWorkspaceApiKey(createTestWorkspace(), {
                member: RequestContext.get(WorkspaceMember),
                name: "Expired",
                expiresAt: new Date(0),
              }),
        ).rejects.toThrow("expiration must be in the future");
        expect(key).toMatchObject(original);
        expect(em.flush).not.toHaveBeenCalled();
        expect(em.create).not.toHaveBeenCalled();
        expect(await update({ expiresAt: null })).toMatchObject({
          expiresAt: null,
        });
        expect(key).toMatchObject(original);
        expect(writeQuery.execute).toHaveBeenCalledOnce();
        expect(em.flush).not.toHaveBeenCalled();
      },
    );
    for (const operation of ["permissions", "revoke"] as const) {
      apiKeyTest(
        `publishes ${scope} credential ${operation} changes only after commit`,
        async () => {
          const { service, em, writeQuery } = createService();
          const user = createTestUser();
          const key = Object.assign(persistedEntity(new ApiKey()), {
            id: "active-key",
            permissions: ["workspace:update", "workspace:read"],
            lastUsedAt: new Date(0),
            owner:
              scope === "user"
                ? ref(User, user)
                : ref(WorkspaceMember, createTestWorkspaceMember()),
          });
          if (scope === "user") {
            RequestContext.set(User, user);
          }
          RequestContext.set<ApiKeyObject | null>(ApiKey, key);
          const ability = new AuthAbility([
            { action: "update", subject: Workspace },
          ]);
          RequestContext.set(AuthAbility, ability);
          em.findOne.mockResolvedValue(key);
          mockRlsContext(em).variables = {
            "app.auth.user.id": user.id,
            "app.auth.workspace.id": createTestWorkspace().id,
            "app.selected.workspace.id": createTestWorkspace().id,
            "app.auth.workspace_member.id": createTestWorkspaceMember().id,
          };
          const update =
            scope === "user"
              ? service.updateUserApiKey
              : service.updateWorkspaceApiKey;
          const invoke = () =>
            operation === "revoke"
              ? (scope === "user"
                  ? service.revokeUserApiKey
                  : service.revokeWorkspaceApiKey)(key.id)
              : update(key.id, { permissions: ["workspace:read"] });
          writeQuery.execute.mockRejectedValueOnce(new Error("Commit failed"));
          await expect(invoke()).rejects.toThrow("Commit failed");
          expect(RequestContext.get(ApiKey)).toMatchObject(toApiKeyView(key));
          expect(key.revokedAt).toBeNull();
          expect(key.lastUsedAt).toEqual(new Date(0));
          expect(key.permissions).toEqual([
            "workspace:update",
            "workspace:read",
          ]);
          expect(RequestContext.get(AuthAbility)).toBe(ability);
          expect(em.setSessionContext).not.toHaveBeenCalled();
          const beforeCommit = () => {
            expect(RequestContext.get(ApiKey)).toMatchObject(toApiKeyView(key));
            expect(em.setSessionContext).not.toHaveBeenCalled();
          };
          writeQuery.execute.mockImplementationOnce(() => {
            beforeCommit();
            return Promise.resolve({ updatedAt: new Date() });
          });
          const changed = await invoke();
          if (operation === "revoke") {
            expect(changed.lastUsedAt).toBeInstanceOf(Date);
            expect(key.lastUsedAt).toEqual(new Date(0));
          }
          if (operation === "permissions") {
            expect(
              RequestContext.get(AuthAbility)?.can("update", Workspace),
            ).toBe(false);
            expect(RequestContext.get(ApiKey)).toMatchObject(changed);
            expect(em.setSessionContext).not.toHaveBeenCalled();
          } else {
            expect(RequestContext.get(AuthAbility)).toBeUndefined();
            expect(RequestContext.get(ApiKey)).toBeUndefined();
            expect(RequestContext.get(User)).toBeUndefined();
            expect(RequestContext.get(WorkspaceMember)).toBeUndefined();
            expect(
              RequestContext.get<Workspace | null>(SELECTED_WORKSPACE),
            ).toBeInstanceOf(Workspace);
            expect(em.setSessionContext).toHaveBeenCalledWith({
              role: "anonymous",
              variables: {
                "app.auth.user.id": "",
                "app.auth.workspace.id": "",
                "app.selected.workspace.id":
                  RequestContext.get<Workspace | null>(SELECTED_WORKSPACE)?.id,
                "app.auth.workspace_member.id": "",
              },
            });
          }
        },
      );
    }
    for (const action of ["update", "revoke"] as const) {
      apiKeyTest(
        `checks ${scope} ${action} ability against the loaded API key`,
        async () => {
          const { service, em, authorization } = createService();
          const key = Object.assign(persistedEntity(new ApiKey()), {
            user: scope === "user" ? ref(User, createTestUser()) : null,
            member:
              scope === "workspace"
                ? ref(WorkspaceMember, createTestWorkspaceMember())
                : null,
          });
          em.findOne.mockResolvedValue(key);
          const assertion =
            scope === "user"
              ? authorization.authorize
              : authorization.authorize;
          vi.mocked(assertion).mockImplementation((_action, subject) => {
            if (subject === key) {
              throw new ForbiddenException();
            }
          });
          const operation =
            scope === "user"
              ? action === "update"
                ? () => service.updateUserApiKey(key.id, { name: "Denied" })
                : () => service.revokeUserApiKey(key.id)
              : action === "update"
                ? () =>
                    service.updateWorkspaceApiKey(key.id, { name: "Denied" })
                : () => service.revokeWorkspaceApiKey(key.id);
          await expect(operation()).rejects.toBeInstanceOf(ForbiddenException);
          expect(assertion).toHaveBeenCalledWith(
            "write",
            scope === "user" ? UserApiKey : WorkspaceApiKey,
          );
          expect(assertion).toHaveBeenLastCalledWith("write", key);
          expect(key.name).not.toBe("Denied");
          expect(em.flush).not.toHaveBeenCalled();
        },
      );
    }
  }
  apiKeyTest(
    "keeps update/revoke in the request RLS context and excludes the credential hash",
    async () => {
      const { service, em } = createService();
      const context = mockRlsContext(em);
      const key = createTestApiKey();
      em.findOne.mockResolvedValue(key);
      await service.updateWorkspaceApiKey(key.id, { name: "Scoped update" });
      await service.revokeWorkspaceApiKey(key.id);
      expect(em.findOne).toHaveBeenCalledWith(
        ApiKey,
        { id: key.id, ownerType: "workspace_member" },
        {
          populate: ["owner"],
          exclude: ["key"],
          refresh: true,
        },
      );
      expect(em.fork).not.toHaveBeenCalled();
      expect(em.getSessionContext()).toEqual(context);
    },
  );
  apiKeyTest(
    "rejects foreign owners even when a misconfigured database returns their keys",
    async () => {
      const { service, em, authorization } = createService();
      vi.mocked(authorization.assertCurrentUser).mockRestore();
      RequestContext.set(User, createTestUser());
      const foreignUser = Object.assign(createTestUser(), {
        id: "foreign-user",
      });
      const foreignWorkspace = Object.assign(createTestWorkspace(), {
        id: "foreign-workspace",
      });
      for (const owner of [foreignUser, foreignWorkspace]) {
        const key = Object.assign(
          owner instanceof User
            ? persistedEntity(new ApiKey())
            : persistedEntity(new ApiKey()),
          {
            user: owner instanceof User ? ref(User, owner) : null,
            member:
              owner instanceof Workspace
                ? ref(
                    WorkspaceMember,
                    Object.assign(createTestWorkspaceMember(), {
                      workspace: ref(Workspace, owner),
                    }),
                  )
                : null,
          },
        );
        em.findOne.mockResolvedValue(key);
        const update =
          owner instanceof User
            ? () => service.updateUserApiKey(key.id, { name: "Denied" })
            : () => service.updateWorkspaceApiKey(key.id, { name: "Denied" });
        const revoke =
          owner instanceof User
            ? () => service.revokeUserApiKey(key.id)
            : () => service.revokeWorkspaceApiKey(key.id);
        await expect(update()).rejects.toBeInstanceOf(ForbiddenException);
        await expect(revoke()).rejects.toBeInstanceOf(ForbiddenException);
      }
      expect(em.flush).not.toHaveBeenCalled();
    },
  );
  apiKeyTest("rejects invalid prefixes and permission values", async () => {
    const { em, service } = createService();
    const workspace = createTestWorkspace();
    await expect(
      service.createWorkspaceApiKey(workspace, {
        member: RequestContext.get(WorkspaceMember),
        name: "Invalid prefix",
        prefix: "",
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.createWorkspaceApiKey(workspace, {
        member: RequestContext.get(WorkspaceMember),
        name: "Whitespace prefix",
        prefix: "bad prefix-",
      }),
    ).rejects.toThrow(
      "API key prefix must contain 1–32 lowercase letters, digits, underscores, or hyphens and start with a lowercase letter",
    );
    await expect(
      service.createWorkspaceApiKey(workspace, {
        member: RequestContext.get(WorkspaceMember),
        name: "Invalid permissions",
        permissions: [""],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(em.create).not.toHaveBeenCalled();
  });
  apiKeyTest(
    "rejects invalid prefix characters, length, and initial characters",
    async () => {
      const { em, service } = createService();
      const workspace = createTestWorkspace();
      const user = createTestUser();
      for (const prefix of [
        "",
        "1a",
        "ABC",
        "aB",
        "-sk",
        "_sk",
        "a.b",
        "a b",
        " a",
        "a\n",
        "a\r",
        "a\u0000",
        "a\u007f",
        "é",
        "a😀",
        "a".repeat(33),
      ]) {
        await expect(
          service.createWorkspaceApiKey(workspace, {
            member: RequestContext.get(WorkspaceMember),
            name: "Invalid",
            prefix,
          }),
        ).rejects.toBeInstanceOf(BadRequestException);
        await expect(
          service.createUserApiKey(user, { name: "Invalid", prefix }),
        ).rejects.toBeInstanceOf(BadRequestException);
      }
      expect(em.create).not.toHaveBeenCalled();
      expect(em.flush).not.toHaveBeenCalled();
    },
  );
  apiKeyTest(
    "isolates configured prefixes and lets explicit prefixes override defaults",
    async () => {
      const { service } = createService({
        apiKey: {
          user: { defaultPrefix: "personal_" },
          workspace: { defaultPrefix: "team_" },
        },
      });
      const userKey = await service.createUserApiKey(createTestUser(), {
        name: "User",
      });
      const memberKey = await service.createWorkspaceApiKey(
        createTestWorkspace(),
        {
          member: RequestContext.get(WorkspaceMember),
          name: "Workspace",
        },
      );
      expect(userKey.apiKey).toMatch(/^personal_[A-Za-z0-9_-]{64}$/u);
      expect(userKey.entity.prefix).toBe("personal_");
      expect(memberKey.apiKey).toMatch(/^team_[A-Za-z0-9_-]{64}$/u);
      expect(memberKey.entity.prefix).toBe("team_");
      for (const created of [
        await service.createUserApiKey(createTestUser(), {
          name: "Explicit",
          prefix: "custom_",
        }),
        await service.createWorkspaceApiKey(createTestWorkspace(), {
          member: RequestContext.get(WorkspaceMember),
          name: "Explicit",
          prefix: "custom_",
        }),
      ]) {
        expect(created.apiKey).toMatch(/^custom_[A-Za-z0-9_-]{64}$/u);
        expect(created.entity.prefix).toBe("custom_");
      }
      const { service: fallback } = createService({
        apiKey: { user: { defaultPrefix: "personal_" } },
      });
      expect(
        (
          await fallback.createWorkspaceApiKey(createTestWorkspace(), {
            member: RequestContext.get(WorkspaceMember),
            name: "Fallback",
          })
        ).entity.prefix,
      ).toBe("ws_");
    },
  );
  apiKeyTest(
    "rejects invalid configured prefixes before persistence",
    async () => {
      const { service, em } = createService({
        apiKey: {
          user: { defaultPrefix: "_invalid" },
          workspace: { defaultPrefix: "invalid prefix" },
        },
      });
      await expect(
        service.createUserApiKey(createTestUser(), { name: "Invalid" }),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        service.createWorkspaceApiKey(createTestWorkspace(), {
          member: RequestContext.get(WorkspaceMember),
          name: "Invalid",
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(em.create).not.toHaveBeenCalled();
    },
  );
  apiKeyTest(
    "accepts valid prefix boundaries and uses owner-specific defaults",
    async () => {
      const { service } = createService();
      const user = createTestUser();
      const defaultKey = await service.createUserApiKey(user, {
        name: "Default",
      });
      expect(defaultKey.entity.prefix).toBe("user_");
      expect(defaultKey.apiKey).toMatch(/^user_[A-Za-z0-9_-]{64}$/u);
      const memberKey = await service.createWorkspaceApiKey(
        createTestWorkspace(),
        {
          member: RequestContext.get(WorkspaceMember),
          name: "Default workspace",
        },
      );
      expect(memberKey.entity.prefix).toBe("ws_");
      expect(memberKey.apiKey).toMatch(/^ws_[A-Za-z0-9_-]{64}$/u);
      for (const prefix of [
        "sk",
        "sk-",
        "a",
        "abc123-",
        "user_",
        "ws_",
        "a-b",
        "a".repeat(32),
        `${"a".repeat(31)}-`,
      ]) {
        const created = await service.createUserApiKey(user, {
          name: "Valid",
          prefix,
        });
        expect(created.entity.prefix).toBe(prefix);
        expect(created.apiKey.slice(0, prefix.length)).toBe(prefix);
        expect(created.apiKey.slice(prefix.length)).toMatch(
          /^[A-Za-z0-9_-]{64}$/u,
        );
      }
      await expect(
        createService({
          apiKey: { user: { defaultPrefix: "invalid prefix" } },
        }).service.createUserApiKey(user, {
          name: "Explicit override",
          prefix: "a1",
        }),
      ).resolves.toBeDefined();
    },
  );
  apiKeyTest("updates and revokes accessible keys", async () => {
    const { em, service } = createService();
    const apiKey = createTestApiKey();
    em.findOne.mockResolvedValue(apiKey);
    const expiresAt = new Date(Date.now() + 60000);
    const permissions = ["workspace:update"];
    const updated = await service.updateWorkspaceApiKey(apiKey.id, {
      expiresAt,
      name: "Renamed",
      permissions,
    });
    expect(updated).toMatchObject({
      id: apiKey.id,
      name: "Renamed",
      expiresAt,
      permissions,
    });
    expect(updated.lastModifiedBy?.id).toBe(createTestWorkspaceMember().id);
    expect(updated.lastModifiedAt).toBeInstanceOf(Date);
    expect(apiKey.name).toBe("Deploy key");
    expect(apiKey.expiresAt).toBeNull();
    const persisted = Object.assign(persistedEntity(new ApiKey()), apiKey, {
      name: updated.name,
      expiresAt,
      permissions,
      updatedAt: updated.updatedAt,
    });
    em.findOne.mockResolvedValue(persisted);
    const revoked = await service.revokeWorkspaceApiKey(apiKey.id);
    expect(revoked.revokedAt).toBeInstanceOf(Date);
    expect(revoked.revokedBy?.id).toBe(createTestWorkspaceMember().id);
    em.findOne.mockResolvedValue(
      Object.assign(persistedEntity(new ApiKey()), persisted, {
        revokedAt: revoked.revokedAt,
      }),
    );
    await expect(
      service.updateWorkspaceApiKey(apiKey.id, { name: "Denied" }),
    ).rejects.toThrow("API key is revoked");
  });
});
