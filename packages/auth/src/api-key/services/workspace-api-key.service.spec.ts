import assert from "node:assert/strict";

import { ref } from "@mikro-orm/core";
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
import { stageIdentity } from "../../../test/fixtures/auth-context.fixture.js";
import { persistedEntity } from "../../../test/fixtures/persisted-entity.fixture.js";
import { mockRlsContext } from "../../../test/mock-rls-context.js";
import { omitCredentials } from "../../common/utils/omit-credentials.util.js";
import { User } from "../../core/entities/user.entity.js";
import * as assertCurrentWorkspaceUtil from "../../core/utils/assert-current-workspace.util.js";
import { Workspace } from "../../workspace/entities/workspace.entity.js";
import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import { WorkspaceMemberType } from "../../workspace/enums/workspace-member-type.enum.js";
import { UserApiKeyConnection } from "../dtos/user-api-key.connection.js";
import { UserApiKey } from "../dtos/user-api-key.object.js";
import { WorkspaceApiKeyConnection } from "../dtos/workspace-api-key.connection.js";
import { WorkspaceApiKey } from "../dtos/workspace-api-key.object.js";
import { ApiKey } from "../entities/api-key.entity.js";
import { UserApiKeyEntity } from "../entities/user-api-key.entity.js";
import { WorkspaceApiKeyEntity } from "../entities/workspace-api-key.entity.js";
import type { ApiKeyRecord } from "../types/api-key-record.type.js";

describe("API-key management", () => {
  describe("API-key management services", () => {
    afterEach(() => {
      vi.restoreAllMocks();
      vi.unstubAllEnvs();
    });

    apiKeyTest(
      "restricts a parent member connection without losing the workspace scope",
      async () => {
        const { service } = createService();
        const member = createTestWorkspaceMember();
        const find = vi
          .spyOn(ConnectionManager.prototype, "find")
          .mockResolvedValue({
            edges: [],
            pageInfo: {
              hasNextPage: false,
              hasPreviousPage: false,
              startCursor: null,
              endCursor: null,
            },
          });
        await service.getWorkspaceApiKeyConnection(
          createTestWorkspace(),
          { first: 10 },
          undefined,
          member,
        );
        await service.getWorkspaceApiKeyConnection(
          createTestWorkspace(),
          { first: 10 },
          member,
        );
        const expectedArgs = [
          WorkspaceApiKeyConnection,
          { first: 10 },
          expect.objectContaining({
            where: {
              $and: [
                expect.objectContaining({
                  member: { $in: "member-query" },
                }),
                { member },
              ],
            },
            exclude: ["key"],
          }),
        ] as const;
        expect(find).toHaveBeenNthCalledWith(1, ...expectedArgs);
        expect(find).toHaveBeenNthCalledWith(2, ...expectedArgs);
        const foreign = createTestWorkspaceMember();
        foreign.workspace = ref(
          Workspace,
          Object.assign(createTestWorkspace(), { id: "other-workspace" }),
        );
        await expect(
          service.getWorkspaceApiKeyConnection(
            createTestWorkspace(),
            { first: 10 },
            foreign,
          ),
        ).rejects.toThrow("selected workspace");
        expect(find).toHaveBeenCalledTimes(2);
      },
    );

    for (const permissions of [[], ["workspace:read"]]) {
      apiKeyTest(
        `creates a service account when no owner is supplied (${String(permissions.length)} explicit grants)`,
        async () => {
          const { service } = createService();
          const current = RequestContext.get(WorkspaceMember);
          const created = await service.createWorkspaceApiKey(
            createTestWorkspace(),
            {
              name: "Automation",
              permissions,
            },
          );
          expect(created.entity.member?.id).not.toBe(current?.id);
          expect(created.entity.member).toMatchObject({
            name: "Automation",
            type: "SERVICE_ACCOUNT",
            user: null,
            roles: permissions.length ? [] : ["member"],
            permissions,
          });
        },
      );
    }
    apiKeyTest(
      "accepts a member entity without creating another service account",
      async () => {
        const { service } = createService();
        const member = createTestWorkspaceMember();
        const created = await service.createWorkspaceApiKey(
          createTestWorkspace(),
          {
            name: "Own key",
            member,
          },
        );
        expect(created.entity.member).toBe(member);
      },
    );
    apiKeyTest(
      "prevents a restricted member key from creating or managing inherited keys",
      async () => {
        const { service, em } = createService();
        const member = createTestWorkspaceMember();
        const target = Object.assign(new WorkspaceApiKeyEntity(), {
          member,
          permissions: [],
        });
        em.findOne.mockResolvedValue(target);
        stageIdentity({
          apiKey: Object.assign(new WorkspaceApiKeyEntity(), {
            member,
            permissions: ["workspace:read"],
          }),
        });
        await expect(
          service.createWorkspaceApiKey(createTestWorkspace(), {
            name: "Broader",
            member,
            permissions: [],
          }),
        ).rejects.toThrow("Unrestricted API keys");
        await expect(service.revokeWorkspaceApiKey(target.id)).rejects.toThrow(
          "Unrestricted API keys",
        );
        expect(em.flush).not.toHaveBeenCalled();
      },
    );
    for (const source of ["explicit", "default"]) {
      apiKeyTest(
        `rejects ${source} grants above the target service account even when the issuer has them`,
        async () => {
          const { service, em } = createService({
            features: {
              apiKey: {
                workspace: {
                  enabled: true,
                  defaultPermissions: ["workspace:delete"],
                },
              },
            },
          });
          const target: WorkspaceMember = Object.assign(
            createTestWorkspaceMember(),
            {
              id: "service-member",
              type: WorkspaceMemberType.SERVICE_ACCOUNT,
              user: null,
              roles: ["member"],
              permissions: [],
            },
          );
          em.findOne.mockResolvedValue(target);
          await expect(
            service.createWorkspaceApiKey(createTestWorkspace(), {
              name: "Deploy",
              member: target.id,
              ...(source === "explicit"
                ? { permissions: ["workspace:delete"] }
                : {}),
            }),
          ).rejects.toThrow(
            "WorkspaceMember API key permissions exceed owner permissions",
          );
          expect(em.persist).not.toHaveBeenCalled();
        },
      );
    }
    apiKeyTest(
      "issues only role and direct grants of the target member and enforces them on updates",
      async () => {
        const { service, em } = createService();
        const target: WorkspaceMember = Object.assign(
          createTestWorkspaceMember(),
          {
            id: "service-member",
            type: WorkspaceMemberType.SERVICE_ACCOUNT,
            user: null,
            roles: ["member"],
            permissions: ["workspace:update"],
          },
        );
        em.findOne.mockResolvedValue(target);
        const { entity } = await service.createWorkspaceApiKey(
          createTestWorkspace(),
          {
            name: "Deploy",
            member: target.id,
            permissions: ["workspace-member:read", "workspace:update"],
          },
        );
        const creation = em.create.mock.results.at(-1);
        assert(creation);
        em.findOne.mockResolvedValue(creation.value);
        em.flush.mockClear();
        await expect(
          service.updateWorkspaceApiKey(entity.id, {
            permissions: ["workspace:delete"],
          }),
        ).rejects.toThrow(
          "WorkspaceMember API key permissions exceed owner permissions",
        );
        expect(em.flush).not.toHaveBeenCalled();
        target.permissions = [];
        await expect(
          service.updateWorkspaceApiKey(entity.id, {
            expiresAt: new Date(Date.now() + 60000),
          }),
        ).rejects.toThrow(
          "WorkspaceMember API key permissions exceed owner permissions",
        );
        await expect(
          service.revokeWorkspaceApiKey(entity.id),
        ).resolves.toMatchObject({ revokedAt: expect.any(Date) });
      },
    );
    for (const kind of [
      "self",
      "other-user",
      "service-account",
      "disabled",
      "foreign-workspace",
      "missing",
    ]) {
      apiKeyTest(
        `checks the member owner before issuing a key: ${kind}`,
        async () => {
          const { service, em } = createService();
          const target = Object.assign(createTestWorkspaceMember(), {
            id: "target-member",
          });
          if (kind === "other-user") {
            target.user = ref(
              User,
              Object.assign(createTestUser(), { id: "other-user" }),
            );
          }
          if (kind === "service-account") {
            target.type = WorkspaceMemberType.SERVICE_ACCOUNT;
            target.user = null;
          }
          if (kind === "disabled") {
            target.status = "DISABLED";
          }
          if (kind === "foreign-workspace") {
            target.workspace = ref(
              Workspace,
              Object.assign(createTestWorkspace(), { id: "foreign" }),
            );
          }
          em.findOne.mockResolvedValue(kind === "missing" ? null : target);
          const create = service.createWorkspaceApiKey(createTestWorkspace(), {
            name: "Key",
            member: target.id,
          });
          if (kind === "self" || kind === "service-account") {
            await expect(create).resolves.toMatchObject({
              entity: { member: target },
            });
            expect(em.create).toHaveBeenCalledWith(
              WorkspaceApiKeyEntity,
              expect.objectContaining({ member: target }),
              undefined,
            );
          } else {
            await expect(create).rejects.toThrow();
            expect(em.create).not.toHaveBeenCalled();
            expect(em.persist).not.toHaveBeenCalled();
          }
        },
      );
    }
    apiKeyTest("rejects keys without an owner before any write", async () => {
      const { service, em } = createService();
      for (const Entity of [UserApiKeyEntity, WorkspaceApiKeyEntity]) {
        const key = new Entity();
        em.findOne.mockResolvedValue(key);
        const update =
          Entity === UserApiKeyEntity
            ? service.updateUserApiKey(key.id, { name: "Denied" })
            : service.updateWorkspaceApiKey(key.id, { name: "Denied" });
        await expect(update).rejects.toThrow("API key owner is missing");
      }
      expect(em.flush).not.toHaveBeenCalled();
    });
    apiKeyTest(
      "keeps allowlists and default selections isolated between key scopes",
      async () => {
        const { service } = createService({
          features: {
            apiKey: {
              user: {
                enabled: true,
                allowedPermissions: [],
                defaultPermissions: [],
              },
              workspace: {
                enabled: true,
                allowedPermissions: ["workspace:update"],
                defaultPermissions: ["workspace:update"],
              },
            },
          },
        });
        expect(
          service
            .getUserApiKeyPermissions(createTestUser())
            .every((option) => !option.grantable && !option.default),
        ).toBe(true);
        expect(
          service.getWorkspaceApiKeyPermissions(createTestWorkspace()),
        ).toContainEqual({
          permission: "workspace:update",
          default: true,
          grantable: true,
        });
        await expect(
          service.createUserApiKey(createTestUser(), {
            name: "Denied",
            permissions: ["workspace:update"],
          }),
        ).rejects.toThrow("configured allowedPermissions");
        await expect(
          service.createWorkspaceApiKey(createTestWorkspace(), {
            member: RequestContext.get(WorkspaceMember),
            name: "Allowed",
          }),
        ).resolves.toMatchObject({
          entity: { permissions: ["workspace:update"] },
        });
      },
    );
    apiKeyTest(
      "reports configured defaults independently of grantability for both key scopes",
      () => {
        const { service } = createService({
          features: {
            apiKey: {
              user: {
                enabled: true,
                defaultPermissions: [
                  "workspace:update",
                  "workspace-member:write",
                ],
              },
              workspace: {
                enabled: true,
                defaultPermissions: [
                  "workspace:update",
                  "workspace-member:write",
                ],
              },
            },
          },
        });
        RequestContext.set(
          WorkspaceMember,
          Object.assign(createTestWorkspaceMember(), {
            roles: ["member"],
            permissions: ["workspace:update"],
          }),
        );
        RequestContext.set<ApiKeyRecord | null>(
          ApiKey,
          Object.assign(persistedEntity(new UserApiKeyEntity()), {
            user: ref(User, createTestUser()),
            permissions: ["workspace:update"],
          }),
        );
        for (const options of [
          service.getUserApiKeyPermissions(createTestUser()),
          service.getWorkspaceApiKeyPermissions(createTestWorkspace()),
        ]) {
          expect(options).toContainEqual({
            permission: "workspace:update",
            grantable: true,
            default: true,
          });
          expect(options).toContainEqual({
            permission: "workspace-member:write",
            grantable: false,
            default: true,
          });
          expect(
            options
              .filter((option) => option.default)
              .map((option) => option.permission)
              .sort(),
          ).toEqual(["workspace-member:write", "workspace:update"]);
        }
      },
    );
    apiKeyTest("does not invent defaults when none are configured", () => {
      const { service } = createService();
      expect(service.getUserApiKeyPermissions(createTestUser())).toEqual(
        expect.arrayContaining([expect.objectContaining({ default: false })]),
      );
      expect(
        service
          .getWorkspaceApiKeyPermissions(createTestWorkspace())
          .every((option) => !option.default),
      ).toBe(true);
    });
    apiKeyTest(
      "reports key grantability using both caller ceilings and configuration",
      () => {
        const { service } = createService({
          features: {
            apiKey: {
              user: {
                enabled: true,
                allowedPermissions: [
                  "workspace-member:write",
                  "user:read",
                  "user:delete",
                  "workspace-member:invite",
                ],
              },
              workspace: {
                enabled: true,
                allowedPermissions: [
                  "workspace-member:write",
                  "user:read",
                  "user:delete",
                  "workspace-member:invite",
                ],
              },
            },
          },
        });
        const user = Object.assign(createTestUser(), {
          roles: ["user"],
          permissions: ["user:read"],
        });
        RequestContext.set(User, user);
        RequestContext.set(
          WorkspaceMember,
          Object.assign(createTestWorkspaceMember(), {
            roles: ["member"],
            permissions: ["workspace:update", "workspace-member:write"],
          }),
        );
        const workspaceOptions = service.getWorkspaceApiKeyPermissions(
          createTestWorkspace(),
        );
        expect(
          workspaceOptions
            .filter((option) => option.grantable)
            .map((option) => option.permission),
        ).toEqual(["workspace-member:write"]);
        expect(workspaceOptions).toContainEqual({
          permission: "workspace-member:invite",
          grantable: false,
          default: false,
        });
        const userOptions = service.getUserApiKeyPermissions(user);
        expect(userOptions).toContainEqual({
          permission: "user:read",
          grantable: true,
          default: false,
        });
        expect(userOptions).toContainEqual({
          permission: "user:delete",
          grantable: false,
          default: false,
        });
        expect(userOptions).toContainEqual({
          permission: "workspace:update",
          grantable: false,
          default: false,
        });
        expect(userOptions).toContainEqual({
          permission: "workspace-member:invite",
          grantable: true,
          default: false,
        });
        stageIdentity({
          apiKey: Object.assign(persistedEntity(new UserApiKeyEntity()), {
            user: ref(User, user),
            permissions: ["user:read"],
          }),
        });
        expect(
          service
            .getUserApiKeyPermissions(user)
            .filter((option) => option.grantable)
            .map((option) => option.permission),
        ).toEqual(["user:read"]);
      },
    );
    apiKeyTest(
      "paginates user and member keys in the authorized ORM context",
      async () => {
        const { service, em, authorization } = createService();
        vi.spyOn(assertCurrentWorkspaceUtil, "assertCurrentWorkspace");
        const user = createTestUser();
        const workspace = createTestWorkspace();
        const args = { first: 10, after: "cursor" };
        const result = {
          edges: [] as {
            cursor: string;
            node: object;
          }[],
          pageInfo: {},
        };
        const find = vi
          .spyOn(ConnectionManager.prototype, "find")
          .mockResolvedValue(result as never);
        const session = mockRlsContext(em);
        await expect(
          service.getUserApiKeyConnection(user, args),
        ).resolves.toEqual({
          ...result,
          edges: result.edges.map((edge) => ({
            ...edge,
            node: omitCredentials(edge.node, [
              "key",
              "token",
              "password",
              "accessToken",
              "refreshToken",
              "idToken",
            ]),
          })),
        });
        expect(find).toHaveBeenLastCalledWith(UserApiKeyConnection, args, {
          where: { user },
          exclude: ["key"],
        });
        await expect(
          service.getWorkspaceApiKeyConnection(workspace, args),
        ).resolves.toEqual({
          ...result,
          edges: result.edges.map((edge) => ({
            ...edge,
            node: omitCredentials(edge.node, [
              "key",
              "token",
              "password",
              "accessToken",
              "refreshToken",
              "idToken",
            ]),
          })),
        });
        expect(find).toHaveBeenLastCalledWith(WorkspaceApiKeyConnection, args, {
          where: expect.objectContaining({ member: { $in: "member-query" } }),
          populate: ["member"],
          exclude: ["key"],
        });
        expect(find.mock.instances[0]).toHaveProperty("em", em);
        expect(authorization.assertCurrentUser).toHaveBeenCalledWith(user);
        expect(authorization.authorize).toHaveBeenCalledWith(
          "read",
          UserApiKey,
        );
        expect(authorization.assertCurrentWorkspace).toHaveBeenCalledWith(
          workspace,
        );
        expect(authorization.authorize).toHaveBeenCalledWith(
          "read",
          WorkspaceApiKey,
        );
        expect(em.fork).not.toHaveBeenCalled();
        expect(em.getSessionContext()).toEqual(session);
      },
    );
    apiKeyTest(
      "rejects API-key pagination before creating a connection query",
      async () => {
        const { service, authorization } = createService();
        const find = vi.spyOn(ConnectionManager.prototype, "find");
        vi.mocked(authorization.authorize).mockImplementation(() => {
          throw new ForbiddenException();
        });
        vi.mocked(authorization.authorize).mockImplementation(() => {
          throw new ForbiddenException();
        });
        await expect(
          service.getUserApiKeyConnection(createTestUser(), { first: 10 }),
        ).rejects.toBeInstanceOf(ForbiddenException);
        await expect(
          service.getWorkspaceApiKeyConnection(createTestWorkspace(), {
            first: 10,
          }),
        ).rejects.toBeInstanceOf(ForbiddenException);
        expect(find).not.toHaveBeenCalled();
      },
    );
    apiKeyTest(
      "creates a prefixed key and stores only its SHA-256 hash",
      async () => {
        const { em, service } = createService({
          features: {
            apiKey: { workspace: { enabled: true, defaultPrefix: "nb-" } },
          },
        });
        const workspace = createTestWorkspace();
        const member = RequestContext.get(WorkspaceMember);
        if (!member) {
          throw new Error("Missing test member");
        }
        member.workspace = workspace as never;
        const result = await service.createWorkspaceApiKey(workspace, {
          member: RequestContext.get(WorkspaceMember),
          name: "Deploy key",
        });
        expect(result.apiKey).toMatch(/^nb-[A-Za-z0-9_-]{64}$/);
        expect(em.create).toHaveBeenCalledWith(
          WorkspaceApiKeyEntity,
          expect.objectContaining({
            revokedAt: null,
            key: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/),
            name: "Deploy key",
            permissions: [],
            prefix: "nb-",
            start: result.apiKey.slice(0, 8),
            member,
          }),
          undefined,
        );
        expect(JSON.stringify(result.entity)).not.toContain(result.apiKey);
        expect(em.flush).toHaveBeenCalledTimes(1);
      },
    );
    apiKeyTest(
      "allows both key scopes to carry member invitation management",
      async () => {
        const { em, service } = createService();
        await service.createWorkspaceApiKey(createTestWorkspace(), {
          member: RequestContext.get(WorkspaceMember),
          name: "WorkspaceInvitation manager",
          permissions: ["workspace-member:invite"],
        });
        expect(em.create).toHaveBeenCalledWith(
          WorkspaceApiKeyEntity,
          expect.objectContaining({ permissions: ["workspace-member:invite"] }),
          undefined,
        );
        const existing = createTestApiKey();
        em.findOne.mockResolvedValue(existing);
        const updated = await service.updateWorkspaceApiKey(existing.id, {
          permissions: ["workspace-member:invite"],
        });
        expect(updated.permissions).toEqual(["workspace-member:invite"]);
        expect(existing.permissions).toEqual([]);
        await service.createUserApiKey(createTestUser(), {
          name: "Human inviter",
          permissions: ["workspace-member:invite"],
        });
        expect(em.create).toHaveBeenCalledWith(
          UserApiKeyEntity,
          expect.objectContaining({ permissions: ["workspace-member:invite"] }),
          undefined,
        );
      },
    );
    apiKeyTest("stores workspace permissions as string values", async () => {
      const { em, service } = createService();
      const workspace = createTestWorkspace();
      const permissions = ["workspace:update"];
      await service.createWorkspaceApiKey(workspace, {
        member: RequestContext.get(WorkspaceMember),
        name: "Deploy key",
        permissions,
      });
      expect(em.create).toHaveBeenCalledWith(
        WorkspaceApiKeyEntity,
        expect.objectContaining({ permissions }),
        undefined,
      );
    });
    apiKeyTest(
      "uses independent scope defaults only when creation omits permissions",
      async () => {
        const { em, service } = createService({
          features: {
            apiKey: {
              user: { enabled: true, defaultPermissions: ["user:read"] },
              workspace: {
                enabled: true,
                defaultPermissions: ["workspace:update"],
              },
            },
          },
        });
        const workspace = createTestWorkspace();
        await service.createWorkspaceApiKey(workspace, {
          member: RequestContext.get(WorkspaceMember),
          name: "Default permissions",
        });
        await service.createWorkspaceApiKey(workspace, {
          member: RequestContext.get(WorkspaceMember),
          name: "Explicitly empty permissions",
          permissions: null,
        });
        await service.createUserApiKey(
          Object.assign(createTestUser(), { permissions: ["user:read"] }),
          {
            name: "Independent defaults for user keys",
          },
        );
        expect(em.create).toHaveBeenNthCalledWith(
          1,
          WorkspaceApiKeyEntity,
          expect.objectContaining({ permissions: ["workspace:update"] }),
          undefined,
        );
        expect(em.create).toHaveBeenNthCalledWith(
          2,
          WorkspaceApiKeyEntity,
          expect.objectContaining({ permissions: [] }),
          undefined,
        );
        expect(em.create).toHaveBeenNthCalledWith(
          3,
          UserApiKeyEntity,
          expect.objectContaining({ permissions: ["user:read"] }),
          undefined,
        );
      },
    );
  });
});
