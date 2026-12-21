import { ref } from "@mikro-orm/core";
import { ConnectionManager } from "@nest-boot/graphql-connection";
import { RequestContext } from "@nest-boot/request-context";
import { BadRequestException, ForbiddenException } from "@nestjs/common";

import { createTestAuthContext } from "../../../test/fixtures/auth-context.fixture.js";
import { withIdentity } from "../../../test/fixtures/conditional-authorization.fixture.js";
import { withAuthTestFeatures } from "../../../test/fixtures/enabled-auth-features.fixture.js";
import { createTestWorkspaceMemberService } from "../../../test/fixtures/management-services.fixture.js";
import { persistedEntity } from "../../../test/fixtures/persisted-entity.fixture.js";
import {
  createTestUser,
  createTestWorkspace,
  createTestWorkspaceMember,
  createWorkspaceServices,
} from "../../../test/fixtures/workspace-service.fixture.js";
import { restoreAuthorization } from "../../../test/mock-authorization.js";
import { mockRlsContext } from "../../../test/mock-rls-context.js";
import type { ApiKeyObject } from "../../api-key/dtos/api-key.object.js";
import { UserApiKey } from "../../api-key/dtos/user-api-key.object.js";
import { WorkspaceApiKey } from "../../api-key/dtos/workspace-api-key.object.js";
import { ApiKey } from "../../api-key/entities/api-key.entity.js";
import { UserApiKeyEntity } from "../../api-key/entities/user-api-key.entity.js";
import { WorkspaceApiKeyEntity } from "../../api-key/entities/workspace-api-key.entity.js";
import { AuthAbility } from "../../common/auth.ability.js";
import { assertCanGrantPermissions } from "../../common/utils/assert-can-grant-permissions.util.js";
import { canGrantPermissions } from "../../common/utils/can-grant-permissions.util.js";
import { omitCredentials } from "../../common/utils/omit-credentials.util.js";
import { SELECTED_WORKSPACE } from "../../core/constants/auth.constants.js";
import { User } from "../../core/entities/user.entity.js";
import {
  DEFAULT_WORKSPACE_PERMISSIONS,
  DEFAULT_WORKSPACE_ROLES,
} from "../constants/workspace.constants.js";
import { Workspace } from "../entities/workspace.entity.js";
import { WorkspaceInvitation } from "../entities/workspace-invitation.entity.js";
import { WorkspaceMember } from "../entities/workspace-member.entity.js";

describe("WorkspaceMemberService", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(["roles", "permissions"] as const)(
    "publishes own %s only after commit and revokes stale workspace authorization",
    async (field) => {
      const { workspaceMemberService, em } = createWorkspaceServices({
        permissions: ["workspace:delete"],
        roles: { owner: ["workspace:delete"], member: [] },
      });
      const workspace = createTestWorkspace();
      const user = createTestUser();
      const current = Object.assign(createTestWorkspaceMember(), {
        user,
        roles: ["owner"],
      });
      const locked = Object.assign(createTestWorkspaceMember(), {
        user,
        roles: field === "permissions" ? ["member"] : ["owner"],
        permissions: field === "permissions" ? ["workspace:delete"] : [],
      });
      mockRlsContext(em).variables = {
        "app.auth.user.id": user.id,
        "app.auth.workspace.id": workspace.id,
        "app.selected.workspace.id": workspace.id,
        "app.auth.workspace_member.id": current.id,
      };
      em.findOne.mockResolvedValue(locked);
      await RequestContext.run(
        async () => {
          const ability = new AuthAbility([
            { action: "delete", subject: Workspace },
          ]);
          RequestContext.set(User, user);
          RequestContext.set(WorkspaceMember, current);
          RequestContext.set(SELECTED_WORKSPACE, workspace);
          RequestContext.set(AuthAbility, ability);
          const update = () =>
            field === "roles"
              ? workspaceMemberService.setWorkspaceMemberRoles(current, [
                  "member",
                ])
              : workspaceMemberService.setWorkspaceMemberPermissions(
                  current,
                  [],
                );
          em.transactional.mockImplementationOnce(async (callback) => {
            await callback(em);
            throw new Error("Commit failed");
          });
          await expect(update()).rejects.toThrow("Commit failed");
          expect(RequestContext.get(WorkspaceMember)).toBe(current);
          expect(RequestContext.get(AuthAbility)).toBe(ability);
          expect(em.setSessionContext).not.toHaveBeenCalled();
          await update();
          expect(RequestContext.get(WorkspaceMember)).toBe(locked);
          expect(RequestContext.get<Workspace | null>(SELECTED_WORKSPACE)).toBe(
            workspace,
          );
          expect(
            RequestContext.get(AuthAbility)?.can("delete", Workspace),
          ).toBe(false);
          expect(em.setSessionContext).not.toHaveBeenCalled();
        },
        { type: "test" },
      );
    },
  );

  it("preserves distinct configured case variants in direct member permissions", async () => {
    const permissions = ["Project:READ", "project:read"];
    const { em, workspaceMemberService } = createWorkspaceServices({
      permissions,
    });
    const member = createTestWorkspaceMember();
    em.findOne.mockResolvedValue(member);
    await workspaceMemberService.setWorkspaceMemberPermissions(
      member,
      permissions,
    );
    expect(member.permissions).toEqual(permissions);
    await expect(
      workspaceMemberService.setWorkspaceMemberPermissions(member, [
        "project:READ",
      ]),
    ).rejects.toThrow("contains unknown permissions: project:READ");
  });

  it("validates direct member permissions against the workspace catalog", async () => {
    const { authorization, em, workspaceMemberService } =
      createWorkspaceServices();
    const workspace = createTestWorkspace();
    const user = createTestUser();
    em.findOne.mockResolvedValue(null);
    await expect(
      workspaceMemberService.addWorkspaceMember(workspace, user, {
        permissions: ["user:read"],
      }),
    ).rejects.toThrow(
      "Workspace member contains unknown permissions: user:read",
    );
    const member = createTestWorkspaceMember();
    await expect(
      workspaceMemberService.setWorkspaceMemberPermissions(member, [
        "workspace:update",
        "workspace:update",
      ]),
    ).rejects.toThrow(
      "Workspace member contains duplicate permissions: workspace:update",
    );
    em.findOne.mockResolvedValue(member);
    await expect(
      workspaceMemberService.setWorkspaceMemberPermissions(member, [
        "workspace:update",
      ]),
    ).resolves.toBe(member);
    expect(member.permissions).toEqual(["workspace:update"]);
    expect(authorization.assertCanGrantPermissions).toHaveBeenCalledWith(
      expect.anything(),
      "workspace",
      ["workspace:update"],
    );
  });

  it("checks role grants against the issuer permission ceiling", async () => {
    const { authorization, em, workspaceMemberService } =
      createWorkspaceServices();
    const member = Object.assign(createTestWorkspaceMember(), {
      roles: ["member"],
    });
    em.findOne.mockResolvedValue(member);
    await workspaceMemberService.setWorkspaceMemberRoles(member, ["admin"]);
    expect(authorization.assertCanGrantPermissions).toHaveBeenCalledWith(
      expect.anything(),
      "workspace",
      expect.arrayContaining(["workspace:update", "workspace-member:write"]),
    );
  });

  it("lists configured roles and updates member roles", async () => {
    const { em, workspaceMemberService } = createWorkspaceServices({
      permissions: [
        "workspace:update",
        "workspace-member:write",
        "workspace:delete",
        "workspace-member:invite",
      ],
      roles: {
        admin: ["workspace:update", "workspace-member:write"],
        member: [],
        owner: ["workspace:delete"],
      },
    });
    const member = Object.assign(createTestWorkspaceMember(), {
      permissions: ["workspace-member:invite"],
      roles: ["member"],
    });
    em.findOne.mockResolvedValue(member);
    expect(workspaceMemberService.listRoles()).toEqual([
      { role: "owner", grantable: true },
      { role: "admin", grantable: true },
      { role: "member", grantable: true },
    ]);
    expect(workspaceMemberService.listPermissions()).toEqual(
      DEFAULT_WORKSPACE_PERMISSIONS.map((permission) => ({
        permission,
        grantable: true,
      })),
    );
    await expect(
      workspaceMemberService.setWorkspaceMemberRoles(member, ["admin"]),
    ).resolves.toBe(member);
    expect(member.roles).toEqual(["admin"]);
    expect(
      workspaceMemberService.getEffectiveWorkspaceMemberPermissions(member),
    ).toEqual(DEFAULT_WORKSPACE_ROLES.admin);
    await expect(
      workspaceMemberService.setWorkspaceMemberRoles(member, ["missing"]),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      workspaceMemberService.setWorkspaceMemberRoles(member, ["owner"]),
    ).resolves.toBe(member);
    expect(member.roles).toEqual(["owner"]);
  });

  it("rejects owner role grants beyond the caller's permission scope", async () => {
    const { em, workspaceMemberService, authorization } =
      createWorkspaceServices();
    const member = createTestWorkspaceMember();
    vi.mocked(authorization.assertCanGrantPermissions).mockImplementation(
      () => {
        throw new ForbiddenException();
      },
    );
    await expect(
      workspaceMemberService.setWorkspaceMemberRoles(member, ["owner"]),
    ).rejects.toThrow(ForbiddenException);
    expect(authorization.assertCanGrantPermissions).toHaveBeenCalledWith(
      expect.anything(),
      "workspace",
      expect.arrayContaining(["workspace:delete"]),
    );
    expect(em.transactional).not.toHaveBeenCalled();
    expect(member.roles).toEqual(["member"]);
  });
});

describe("permission management", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("WorkspaceMemberService direct permission authorization", () => {
    const permissions = [
      "workspace-member:write",
      "workspace:update",
      "workspace:delete",
    ];
    const options = {
      features: {
        workspace: {
          enabled: true,
          permissions,
          creatorRole: "founder",
          roles: {
            founder: permissions,
            admin: ["workspace-member:write", "workspace:update"],
            custom: [],
          },
        },
      },
    };

    it.each([
      {
        role: "admin",
        direct: [],
        key: undefined,
        expected: ["admin", "member", "custom"],
      },
      {
        role: "custom",
        direct: permissions,
        key: undefined,
        expected: ["founder", "custom"],
      },
      {
        role: "founder",
        direct: [],
        key: "user",
        expected: ["custom"],
      },
      {
        role: "founder",
        direct: [],
        key: "workspace",
        expected: ["custom"],
      },
    ])(
      "lists grantable roles for $role with key=$key",
      async ({ role, direct, key, expected }) => {
        const { em } = createWorkspaceServices();
        restoreAuthorization();
        const service = createTestWorkspaceMemberService(
          em,
          options,
          createTestAuthContext(em, options),
        );
        const workspace = createTestWorkspace();
        await RequestContext.run(
          () => {
            const user = createTestUser();
            RequestContext.set(User, user);
            RequestContext.set(SELECTED_WORKSPACE, workspace);
            if (key !== "workspace") {
              RequestContext.set(
                WorkspaceMember,
                Object.assign(createTestWorkspaceMember(), {
                  user: ref(User, user),
                  roles: [role],
                  permissions: direct,
                }),
              );
            }
            if (key) {
              RequestContext.set<ApiKeyObject | null>(
                ApiKey,
                Object.assign(
                  key === "user"
                    ? new UserApiKey(persistedEntity(new UserApiKeyEntity()))
                    : new WorkspaceApiKey(
                        persistedEntity(new WorkspaceApiKeyEntity()),
                      ),
                  {
                    user: key === "user" ? ref(User, user) : null,
                    permissions:
                      key === "user"
                        ? ["workspace-member:write"]
                        : ["workspace-member:write", "workspace:update"],
                  },
                ),
              );
            }
            RequestContext.set(
              AuthAbility,
              new AuthAbility([
                { action: "write", subject: WorkspaceInvitation },
              ]),
            );
            expect(service.listRoles()).toEqual(
              ["owner", "admin", "member", "founder", "custom"].map((role) => ({
                role,
                grantable: expected.includes(role),
              })),
            );
            for (const { role } of service
              .listRoles()
              .filter(({ grantable }) => grantable)) {
              const grants =
                role in DEFAULT_WORKSPACE_ROLES
                  ? DEFAULT_WORKSPACE_ROLES[
                      role as keyof typeof DEFAULT_WORKSPACE_ROLES
                    ]
                  : options.features.workspace.roles[
                      role as keyof typeof options.features.workspace.roles
                    ];
              expect(() => {
                assertCanGrantPermissions(
                  withAuthTestFeatures(options),
                  "workspace",
                  grants,
                );
              }).not.toThrow();
            }
            RequestContext.set(AuthAbility, new AuthAbility());
            expect(() => service.listRoles()).toThrow(ForbiddenException);
            RequestContext.set(
              AuthAbility,
              new AuthAbility([{ action: "read", subject: WorkspaceMember }]),
            );
            expect(
              service.listRoles().every(({ grantable }) => !grantable),
            ).toBe(true);
            expect(service.listPermissions()).toEqual(
              DEFAULT_WORKSPACE_PERMISSIONS.map((permission) => ({
                permission,
                grantable: false,
              })),
            );
            RequestContext.set(
              AuthAbility,
              new AuthAbility([
                { action: "set-permissions", subject: WorkspaceMember },
              ]),
            );
            expect(service.listPermissions()).toEqual(
              DEFAULT_WORKSPACE_PERMISSIONS.map((permission) => ({
                permission,
                grantable: canGrantPermissions(
                  withAuthTestFeatures(options),
                  "workspace",
                  [permission],
                ),
              })),
            );
          },
          { type: "test" },
        );
      },
    );

    it.each([
      {
        name: "administrator",
        role: "admin",
        canUpdate: true,
        grant: "workspace:update",
        allowed: true,
      },
      {
        name: "custom role with direct grants",
        role: "custom",
        canUpdate: true,
        grant: "workspace:update",
        allowed: true,
      },
      {
        name: "creator without update ability",
        role: "founder",
        canUpdate: false,
        grant: "workspace:update",
        allowed: false,
      },
      {
        name: "administrator exceeding the grant ceiling",
        role: "admin",
        canUpdate: true,
        grant: "workspace:delete",
        allowed: false,
      },
      {
        name: "personal API key with narrower grants",
        role: "admin",
        canUpdate: true,
        grant: "workspace:update",
        key: "user",
        allowed: false,
      },
      {
        name: "member API key within its grants",
        role: "admin",
        canUpdate: true,
        grant: "workspace:update",
        key: "workspace",
        allowed: true,
      },
      {
        name: "member API key exceeding its grants",
        role: "admin",
        canUpdate: true,
        grant: "workspace:delete",
        key: "workspace",
        allowed: false,
      },
    ])(
      "checks $name using ability and the credential grant ceiling",
      async (scenario) => {
        const { em } = createWorkspaceServices();
        restoreAuthorization();
        const service = createTestWorkspaceMemberService(
          em,
          options,
          createTestAuthContext(em, options),
        );
        const workspace = createTestWorkspace();
        const target = Object.assign(createTestWorkspaceMember(), {
          workspace: ref(Workspace, workspace),
        });
        em.findOne.mockResolvedValue(target);
        const user = createTestUser();
        const actor = Object.assign(createTestWorkspaceMember(), {
          id: "actor",
          user: ref(User, user),
          workspace: ref(Workspace, workspace),
          roles: [scenario.role],
          permissions:
            scenario.role === "custom"
              ? ["workspace-member:write", "workspace:update"]
              : [],
        });

        await RequestContext.run(
          async () => {
            RequestContext.set(User, user);
            RequestContext.set(SELECTED_WORKSPACE, workspace);
            RequestContext.set(WorkspaceMember, actor);
            if (scenario.key) {
              RequestContext.set<ApiKeyObject | null>(
                ApiKey,
                Object.assign(
                  scenario.key === "user"
                    ? new UserApiKey(persistedEntity(new UserApiKeyEntity()))
                    : new WorkspaceApiKey(
                        persistedEntity(new WorkspaceApiKeyEntity()),
                      ),
                  {
                    user: scenario.key === "user" ? ref(User, user) : null,
                    member:
                      scenario.key === "workspace"
                        ? ref(WorkspaceMember, actor)
                        : null,
                    permissions:
                      scenario.key === "workspace"
                        ? ["workspace-member:write", "workspace:update"]
                        : ["workspace-member:write"],
                  },
                ),
              );
            }
            RequestContext.set(
              AuthAbility,
              new AuthAbility(
                scenario.canUpdate
                  ? [{ action: "set-permissions", subject: WorkspaceMember }]
                  : [],
              ),
            );
            const operation = service.setWorkspaceMemberPermissions(target, [
              scenario.grant,
            ]);
            if (scenario.allowed) {
              await expect(operation).resolves.toBe(target);
              expect(target.permissions).toEqual([scenario.grant]);
              expect(em.flush).toHaveBeenCalledOnce();
            } else {
              await expect(operation).rejects.toBeInstanceOf(
                ForbiddenException,
              );
              expect(target.permissions).toEqual([]);
              expect(em.flush).not.toHaveBeenCalled();
            }
            expect(em.fork).not.toHaveBeenCalled();
          },
          { type: "test" },
        );
      },
    );
  });
});

describe("conditional authorization", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("conditional service authorization", () => {
    it("checks current member reads against the context instance", async () => {
      await withIdentity(({ workspaceMemberService }) => {
        const entity = RequestContext.get(WorkspaceMember);
        if (!entity) {
          throw new Error("Missing test identity");
        }
        const read = () => workspaceMemberService.getCurrentWorkspaceMember();
        expect(read()).toBe(entity);
        entity.id = "blocked";
        expect(() => read()).toThrow(ForbiddenException);
        entity.id = "allowed";
        RequestContext.set(
          AuthAbility,
          new AuthAbility([
            {
              action: "read",
              subject: "WorkspaceMember",
              inverted: true,
            },
          ]),
        );
        expect(() => read()).toThrow(ForbiddenException);
        RequestContext.delete(AuthAbility);
        expect(() => read()).toThrow(ForbiddenException);
        RequestContext.delete(WorkspaceMember);
        RequestContext.delete(SELECTED_WORKSPACE);
        expect(read()).toBeNull();
      });
    });

    it("does not require current-member read ability to remove another member", async () => {
      await withIdentity(async ({ workspaceMemberService, workspace, em }) => {
        const actor = RequestContext.get(WorkspaceMember);
        if (!actor) {
          throw new Error("Missing test member");
        }
        actor.id = "blocked";
        const target = Object.assign(persistedEntity(new WorkspaceMember()), {
          id: "target",
          workspace,
          roles: ["member"],
          status: "ACTIVE",
        });
        em.findOne.mockResolvedValue(target);
        await expect(
          workspaceMemberService.removeWorkspaceMember(target),
        ).resolves.toEqual(omitCredentials(target, ["key"]));
        expect(() =>
          workspaceMemberService.getCurrentWorkspaceMember(),
        ).toThrow(ForbiddenException);
      });
    });

    it("enforces the ownership or ability boundary for a single member read", async () => {
      await withIdentity(
        async ({ workspaceMemberService, em, user, workspace }) => {
          const entity = Object.assign(persistedEntity(new WorkspaceMember()), {
            id: "blocked",
            workspace,
            email: user.email,
          });
          em.findOne.mockResolvedValue(entity);
          await expect(
            workspaceMemberService.getWorkspaceMember(entity.id),
          ).rejects.toThrow(ForbiddenException);
          em.findOne.mockResolvedValue(null);
          await expect(
            workspaceMemberService.getWorkspaceMember(entity.id),
          ).resolves.toBeNull();
        },
      );
    });

    it("uses the ownership or instance-ability boundary for member connections", async () => {
      await withIdentity(async ({ workspaceMemberService, workspace }) => {
        const node = Object.assign(new WorkspaceMember(), { id: "allowed" });
        const result = {
          edges: [{ node, cursor: "cursor" }],
          pageInfo: { hasNextPage: true },
        };
        vi.spyOn(ConnectionManager.prototype, "find").mockResolvedValue(
          result as never,
        );
        const read = () =>
          workspaceMemberService.getWorkspaceMemberConnectionByWorkspace(
            workspace,
            { first: 1 },
          );
        await expect(read()).resolves.toEqual({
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
        node.id = "blocked";
        await expect(read()).rejects.toThrow(ForbiddenException);
        expect(result.edges).toHaveLength(1);
      });
    });

    it("checks proposed member fields before creation", async () => {
      await withIdentity(async ({ em, workspace, workspaceMemberService }) => {
        em.findOne.mockResolvedValue(null);
        await expect(
          workspaceMemberService.addWorkspaceMember(
            workspace,
            Object.assign(persistedEntity(new User()), {
              id: "invitee",
              name: "blocked",
              email: "new@example.com",
            }),
          ),
        ).rejects.toThrow(ForbiddenException);
        expect(em.persist).not.toHaveBeenCalled();
      });
    });
  });
});
