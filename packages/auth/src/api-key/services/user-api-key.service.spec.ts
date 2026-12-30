import { ref } from "@mikro-orm/core";
import { Count } from "@nest-boot/graphql-connection";
import { RequestContext } from "@nest-boot/request-context";
import { ForbiddenException } from "@nestjs/common";

import {
  apiKeyTest,
  createService,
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
import { mockRlsContext } from "../../../test/mock-rls-context.js";
import { AuthAbility } from "../../common/auth.ability.js";
import { omitCredentials } from "../../common/utils/omit-credentials.util.js";
import { SELECTED_WORKSPACE } from "../../core/constants/auth.constants.js";
import { User } from "../../core/entities/user.entity.js";
import type { AuthModuleOptions } from "../../core/interfaces/auth-module-options.interface.js";
import { Workspace } from "../../workspace/entities/workspace.entity.js";
import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import { UserApiKeyConnection } from "../dtos/user-api-key.connection.js";
import { ApiKey } from "../entities/api-key.entity.js";
import { UserApiKey } from "../entities/user-api-key.entity.js";
import type { ApiKeyRecord } from "../types/api-key-record.type.js";
import { toApiKeyRecord } from "../utils/to-api-key-record.util.js";

describe("API-key management", () => {
  describe("API-key management services", () => {
    apiKeyTest(
      "prevents a restricted user key from creating or managing inherited keys",
      async () => {
        const { service, em } = createService();
        const user = createTestUser();
        const target = Object.assign(new UserApiKey(), {
          user,
          permissions: [],
        });
        em.findOne.mockResolvedValue(target);
        stageIdentity({
          apiKey: Object.assign(new UserApiKey(), {
            user,
            permissions: ["workspace:read"],
          }),
        });
        await expect(
          service.createUserApiKey(user, {
            name: "Broader",
            permissions: [],
          }),
        ).rejects.toThrow("Unrestricted API keys");
        await expect(service.revokeUserApiKey(target.id)).rejects.toThrow(
          "Unrestricted API keys",
        );
        expect(em.flush).not.toHaveBeenCalled();
      },
    );

    apiKeyTest(
      "checks conditional read restrictions on the loaded user key",
      async () => {
        const options: AuthModuleOptions = {
          features: { workspace: { enabled: true } },
          buildAbility: ({ builder: { cannot } }) => {
            cannot("read", UserApiKey, { revokedAt: { $ne: null } });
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
        const key = Object.assign(new UserApiKey(), {
          id: "conditional-key",
          key: "already-hydrated-key-hash",
          permissions: [],
          user: ref(User, user),
        });
        const read = () => service.getUserApiKey(key.id, user);
        em.findOne.mockResolvedValue(key);
        const result = await read();
        expect(result).toBeInstanceOf(UserApiKey);
        expect(result?.id).toBe(key.id);
        expect(result).not.toHaveProperty("key");
        expect(key.key).toBe("already-hydrated-key-hash");
        key.revokedAt = new Date();
        await expect(read()).rejects.toThrow(ForbiddenException);
        em.findOne.mockResolvedValue(null);
        await expect(read()).resolves.toBeNull();
      },
    );
    apiKeyTest(
      "rejects a user connection page containing a conditionally denied key without changing pagination",
      async () => {
        const options: AuthModuleOptions = {
          features: { workspace: { enabled: true } },
          buildAbility: ({ builder: { cannot } }) => {
            cannot("read", UserApiKey, { revokedAt: { $ne: null } });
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
        const key = Object.assign(new UserApiKey(), {
          user: ref(User, user),
        });
        const result = {
          edges: [{ cursor: "cursor", node: key }],

          pageInfo: { hasNextPage: true, endCursor: "cursor" },
        };
        vi.spyOn(UserApiKeyConnection, "find").mockResolvedValue(
          result as never,
        );
        const read = () => service.getUserApiKeyConnection(user, { first: 1 });
        const page = await read();
        expect(page.edges).toHaveLength(1);
        expect(page.edges[0].node).toBeInstanceOf(UserApiKey);
        expect(page.edges[0].node).not.toBe(key);
        key.revokedAt = new Date();
        await expect(read()).rejects.toThrow(ForbiddenException);
        expect(result.edges).toHaveLength(1);
        expect(result.pageInfo).toEqual({
          hasNextPage: true,
          endCursor: "cursor",
        });
      },
    );
    for (const reason of ["catalog", "owner"] as const) {
      apiKeyTest(
        `allows renaming and revoking an active user key with stale ${reason} grants without weakening its grants`,
        async () => {
          const options: AuthModuleOptions =
            reason === "catalog"
              ? {
                  features: {
                    workspace: { enabled: true },
                    apiKey: {
                      user: {
                        enabled: true,
                        allowedPermissions: ["user-api-key:write"],
                      },
                      workspace: {
                        enabled: true,
                        allowedPermissions: ["workspace-api-key:write"],
                      },
                    },
                  },
                }
              : { features: { workspace: { enabled: true } } };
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
          const permissions = ["admin.user:read"];
          const key = Object.assign(new UserApiKey(), {
            id: "stale-key",
            permissions,
            user: ref(User, user),
          });
          em.findOne.mockResolvedValue(key);
          await expect(
            service.updateUserApiKey(key.id, { name: "Active rename" }),
          ).resolves.toMatchObject({ name: "Active rename" });
          await expect(
            service.updateUserApiKey(key.id, {
              expiresAt: new Date(Date.now() + 60000),
            }),
          ).rejects.toThrow();
          await expect(
            service.updateUserApiKey(key.id, { permissions }),
          ).rejects.toThrow();
          const revoked = await service.revokeUserApiKey(key.id);
          expect(revoked).toMatchObject({
            id: key.id,
            permissions,
            revokedAt: expect.any(Date),
          });
          expect(key.revokedAt).toBeNull();
          em.findOne.mockResolvedValue(
            Object.assign(new UserApiKey(), key, {
              revokedAt: revoked.revokedAt,
              updatedAt: revoked.updatedAt,
            }),
          );
          expect(key.permissions).toEqual(permissions);
          await expect(
            service.updateUserApiKey(key.id, { name: "Post-revoke rename" }),
          ).rejects.toThrow("API key is revoked");
          expect(writeQuery.execute).toHaveBeenCalledTimes(2);
          expect(em.flush).not.toHaveBeenCalled();
        },
      );
    }
    apiKeyTest(
      "rejects missing user keys and invalid expiration changes without persistence",
      async () => {
        const { em, service, writeQuery } = createService();
        const user = createTestUser();
        RequestContext.set(User, user);
        const key = Object.assign(new UserApiKey(), {
          id: "key",
          user: ref(User, user),
          name: "Original",
          permissions: [],
          expiresAt: new Date(Date.now() + 60000),
        });
        const update = (input: { expiresAt?: Date | null; name?: string }) =>
          service.updateUserApiKey(key.id, input);
        const revoke = () => service.revokeUserApiKey(key.id);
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
          service.createUserApiKey(user, {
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
        `publishes user credential ${operation} changes only after commit`,
        async () => {
          const { service, em, writeQuery } = createService();
          const user = createTestUser();
          const key = Object.assign(new UserApiKey(), {
            id: "active-key",
            permissions: ["workspace:update", "workspace:read"],
            lastUsedAt: new Date(0),
            user: ref(User, user),
          });

          RequestContext.set(User, user);

          RequestContext.set<ApiKeyRecord | null>(ApiKey, key);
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
          const invoke = () =>
            operation === "revoke"
              ? service.revokeUserApiKey(key.id)
              : service.updateUserApiKey(key.id, {
                  permissions: ["workspace:read"],
                });
          writeQuery.execute.mockRejectedValueOnce(new Error("Commit failed"));
          await expect(invoke()).rejects.toThrow("Commit failed");
          expect(RequestContext.get(ApiKey)).toMatchObject(toApiKeyRecord(key));
          expect(key.revokedAt).toBeNull();
          expect(key.lastUsedAt).toEqual(new Date(0));
          expect(key.permissions).toEqual([
            "workspace:update",
            "workspace:read",
          ]);
          expect(RequestContext.get(AuthAbility)).toBe(ability);
          expect(em.setSessionContext).not.toHaveBeenCalled();
          writeQuery.execute.mockImplementationOnce(() => {
            expect(RequestContext.get(ApiKey)).toMatchObject(
              toApiKeyRecord(key),
            );
            expect(em.setSessionContext).not.toHaveBeenCalled();
            return Promise.resolve({ updatedAt: new Date() });
          });
          const changed = await invoke();
          expect(changed.lastUsedAt).toEqual(new Date(0));
          expect(key.lastUsedAt).toEqual(new Date(0));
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
        `checks user ${action} ability against the loaded API key`,
        async () => {
          const { service, em, authorization } = createService();
          const key = Object.assign(new UserApiKey(), {
            user: ref(User, createTestUser()),
          });
          em.findOne.mockResolvedValue(key);
          const { authorize } = authorization;
          vi.mocked(authorize).mockImplementation((_action, subject) => {
            if (subject === key) {
              throw new ForbiddenException();
            }
          });
          const operation =
            action === "update"
              ? () => service.updateUserApiKey(key.id, { name: "Denied" })
              : () => service.revokeUserApiKey(key.id);
          await expect(operation()).rejects.toBeInstanceOf(ForbiddenException);
          expect(authorize).toHaveBeenCalledWith("write", UserApiKey);
          expect(authorize).toHaveBeenLastCalledWith("write", key);
          expect(key.name).not.toBe("Denied");
          expect(em.flush).not.toHaveBeenCalled();
        },
      );
    }

    apiKeyTest(
      "rejects personal key connections for another user before querying",
      async () => {
        const { service, authorization } = createService();
        vi.mocked(authorization.assertCurrentUser).mockRestore();
        RequestContext.set(User, createTestUser());
        const otherUser = Object.assign(createTestUser(), { id: "user-2" });
        const find = vi.spyOn(UserApiKeyConnection, "find");
        await expect(
          service.getUserApiKeyConnection(otherUser, { first: 10 }),
        ).rejects.toBeInstanceOf(ForbiddenException);
        expect(find).not.toHaveBeenCalled();
      },
    );
    afterEach(() => {
      vi.restoreAllMocks();
      vi.unstubAllEnvs();
    });
    apiKeyTest(
      "creates, reads, updates, and revokes keys owned by the current user",
      async () => {
        const { em, service } = createService();
        const user = createTestUser();
        user.permissions = ["admin.user:read"];
        const created = await service.createUserApiKey(user, {
          name: "Personal automation",
          permissions: ["admin.user:read", "workspace:update"],
        });
        expect(em.create).toHaveBeenCalledWith(
          UserApiKey,
          expect.objectContaining({ user }),
          undefined,
        );
        expect(created.entity.createdBy?.id).toBe(user.id);
        expect(created.entity.lastModifiedBy?.id).toBe(user.id);
        expect(created.entity.lastModifiedAt).toBeInstanceOf(Date);
        expect(created.entity.revokedBy).toBeNull();
        em.findOne.mockResolvedValue(
          em.create.mock.results.find(
            (result) => result.value.id === created.entity.id,
          )?.value,
        );
        expect(await service.getUserApiKey(created.entity.id, user)).toEqual(
          omitCredentials(created.entity, ["key"]),
        );
        const updated = await service.updateUserApiKey(created.entity.id, {
          name: "Renamed",
        });
        expect(updated).toMatchObject({
          id: created.entity.id,
          name: "Renamed",
          permissions: created.entity.permissions,
        });
        expect(updated.lastModifiedBy?.id).toBe(user.id);
        expect(updated.lastModifiedAt).toBeInstanceOf(Date);
        const native = em.create.mock.results.find(
          (result) => result.value.id === created.entity.id,
        )?.value;
        em.findOne.mockResolvedValue(
          Object.assign(new UserApiKey(), native, {
            name: updated.name,
            updatedAt: updated.updatedAt,
          }),
        );
        const revoked = await service.revokeUserApiKey(created.entity.id);
        expect(revoked.revokedAt).toBeInstanceOf(Date);
        expect(revoked.revokedBy?.id).toBe(user.id);
        em.findOne.mockResolvedValue(
          Object.assign(new UserApiKey(), native, {
            revokedAt: revoked.revokedAt,
          }),
        );
        await expect(
          service.updateUserApiKey(created.entity.id, { name: "Denied" }),
        ).rejects.toThrow("API key is revoked");
      },
    );
    apiKeyTest(
      "allows user keys to combine configured user and workspace permissions",
      async () => {
        const { em, service } = createService();
        const permissions = ["admin.user:read", "workspace:update"];
        const user = createTestUser();
        user.permissions = ["admin.user:read"];
        await service.createUserApiKey(user, {
          name: "Cross-scope automation",
          permissions,
        });
        expect(em.create).toHaveBeenCalledWith(
          UserApiKey,
          expect.objectContaining({ permissions }),
          undefined,
        );
      },
    );
    apiKeyTest(
      "prevents user keys from exceeding the owner's user permissions",
      async () => {
        const { em, service } = createService();
        const user = createTestUser();
        await expect(
          service.createUserApiKey(user, {
            name: "Workspace automation",
            permissions: ["workspace:update"],
          }),
        ).resolves.toBeDefined();
        await expect(
          service.createUserApiKey(user, {
            name: "Escalated user key",
            permissions: ["admin.user:read"],
          }),
        ).rejects.toThrow(
          "User API key permissions exceed owner permissions: admin.user:read",
        );
        user.roles = ["admin"];
        await expect(
          service.createUserApiKey(user, {
            name: "Administrator key",
            permissions: ["admin.user:read"],
          }),
        ).resolves.toBeDefined();
        expect(em.create).toHaveBeenCalledTimes(2);
      },
    );
    apiKeyTest(
      "prevents user API keys from delegating permissions they do not have",
      async () => {
        const { em, service } = createService();
        const user = Object.assign(createTestUser(), { roles: ["admin"] });
        const targetKey = Object.assign(new UserApiKey(), {
          user: ref(User, user),
          permissions: ["admin.user:read"],
        });
        em.findOne.mockResolvedValue(targetKey);
        const authenticatingKey = Object.assign(new UserApiKey(), {
          user: ref(User, user),
          permissions: ["admin.user:read"],
        });
        await RequestContext.run(async () => {
          RequestContext.set<ApiKeyRecord | null>(ApiKey, authenticatingKey);
          await expect(
            service.createUserApiKey(user, {
              name: "Escalated delegated key",
              permissions: ["admin.user:delete"],
            }),
          ).rejects.toThrow(
            "API key permissions exceed authenticating API key permissions: admin.user:delete",
          );
          await expect(
            service.updateUserApiKey(targetKey.id, {
              permissions: ["admin.user:delete"],
            }),
          ).rejects.toThrow(
            "API key permissions exceed authenticating API key permissions: admin.user:delete",
          );
          targetKey.permissions = ["admin.user:delete"];
          await expect(service.revokeUserApiKey(targetKey.id)).rejects.toThrow(
            "API key permissions exceed authenticating API key permissions: admin.user:delete",
          );
          await expect(
            service.updateUserApiKey(targetKey.id, {
              name: "Still escalated",
            }),
          ).rejects.toThrow(
            "API key permissions exceed authenticating API key permissions: admin.user:delete",
          );
          targetKey.permissions = [];
          await expect(
            service.createUserApiKey(user, {
              name: "Allowed delegated key",
              permissions: ["admin.user:read"],
            }),
          ).resolves.toBeDefined();
        });
      },
    );
    apiKeyTest("does not let one user manage another user's key", async () => {
      const { em, service } = createService();
      const apiKey = Object.assign(new UserApiKey(), {
        user: createTestUser(),
      });
      em.findOne.mockResolvedValue(apiKey);
      const otherUser = Object.assign(createTestUser(), { id: "user-2" });
      await expect(
        service.getUserApiKey(apiKey.id, otherUser),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });
    apiKeyTest(
      "filters personal key connections at the database permission boundary",
      async () => {
        const { service } = createService();
        const user = createTestUser();
        RequestContext.set<ApiKeyRecord | null>(
          ApiKey,
          Object.assign(new UserApiKey(), {
            user: user,
            permissions: ["admin.user:read"],
          }),
        );
        const find = vi
          .spyOn(UserApiKeyConnection, "find")
          .mockResolvedValue({ edges: [], pageInfo: {} } as never);
        const count = vi
          .spyOn(UserApiKeyConnection, "count")
          .mockResolvedValue(Count.from(0));
        await service.getUserApiKeyConnection(user, { first: 10 });
        await service.getUserApiKeyCount(user, { query: "service" });
        expect(count).toHaveBeenCalledWith(
          { query: "service" },
          find.mock.calls[0][1],
        );
        expect(find).toHaveBeenCalledWith(
          { first: 10 },
          {
            where: {
              user,
              permissions: { $contained: ["admin.user:read"], $ne: [] },
            },
          },
        );
      },
    );
    apiKeyTest(
      "prevents authenticating keys from reading, downgrading, or revoking broader keys",
      async () => {
        const { em, service } = createService();
        const user = Object.assign(createTestUser(), { roles: ["admin"] });
        const target = Object.assign(new UserApiKey(), {
          user: user,
          permissions: ["admin.user:delete"],
        });
        em.findOne.mockResolvedValue(target);
        await RequestContext.run(async () => {
          RequestContext.set<ApiKeyRecord | null>(
            ApiKey,
            Object.assign(new UserApiKey(), {
              user: user,
              permissions: ["admin.user:read"],
            }),
          );
          await expect(service.getUserApiKey(target.id, user)).rejects.toThrow(
            ForbiddenException,
          );
          await expect(
            service.updateUserApiKey(target.id, { permissions: [] }),
          ).rejects.toThrow(ForbiddenException);
          await expect(service.revokeUserApiKey(target.id)).rejects.toThrow(
            ForbiddenException,
          );
          expect(em.flush).not.toHaveBeenCalled();
          expect(target.permissions).toEqual(["admin.user:delete"]);
        });
      },
    );
  });
});
describe("conditional service authorization", () => {
  it("checks proposed user-key fields before creation", async () => {
    await withIdentity(async ({ em, user, userApiKeyService }) => {
      em.findOne.mockResolvedValue(null);
      await expect(
        userApiKeyService.createUserApiKey(user, {
          name: "blocked",
        }),
      ).rejects.toThrow(ForbiddenException);
      expect(em.persist).not.toHaveBeenCalled();
    });
  });
});

for (const field of ["name", "permissions", "expiresAt", "prefix"] as const) {
  apiKeyTest(`rejects creation when ${field} is not writable`, async () => {
    const configuration: AuthModuleOptions = {
      features: { workspace: { enabled: true } },
      buildAbility: ({ builder: { cannot } }) => {
        cannot("write", UserApiKey, [field]);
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
      permissions: ["user-api-key:read"],
      expiresAt: new Date(Date.now() + 60_000),
      prefix: "custom_",
    };
    await expect(service.createUserApiKey(user, input)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(em.persist.mock.calls).toHaveLength(0);
    expect(em.flush.mock.calls).toHaveLength(0);
  });
}
