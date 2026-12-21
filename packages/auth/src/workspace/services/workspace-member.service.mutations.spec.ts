import { LockMode } from "@mikro-orm/core";
import { RequestContext } from "@nest-boot/request-context";
import { BadRequestException, ForbiddenException } from "@nestjs/common";

import { createTestAuthContext } from "../../../test/fixtures/auth-context.fixture.js";
import { withAuthTestFeatures } from "../../../test/fixtures/enabled-auth-features.fixture.js";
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
import { WorkspaceApiKey } from "../../api-key/dtos/workspace-api-key.object.js";
import { ApiKey } from "../../api-key/entities/api-key.entity.js";
import { WorkspaceApiKeyEntity } from "../../api-key/entities/workspace-api-key.entity.js";
import { AuthAbility } from "../../common/auth.ability.js";
import { SELECTED_WORKSPACE } from "../../core/constants/auth.constants.js";
import { User } from "../../core/entities/user.entity.js";
import { createAuthAbility } from "../../core/utils/create-auth-ability.util.js";
import { Workspace } from "../entities/workspace.entity.js";
import { WorkspaceInvitation } from "../entities/workspace-invitation.entity.js";
import { WorkspaceMember } from "../entities/workspace-member.entity.js";
import { WorkspaceMemberType } from "../enums/workspace-member-type.enum.js";

describe("WorkspaceMemberService", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    ["workspace-member:write", WorkspaceMemberType.SERVICE_ACCOUNT],
    ["workspace-service-account:write", WorkspaceMemberType.USER],
  ] as const)(
    "rejects updates and removals of %s's excluded member type",
    async (permission, type) => {
      const { workspaceMemberService, em } = createWorkspaceServices();
      const workspace = createTestWorkspace();
      const target = Object.assign(createTestWorkspaceMember(), {
        id: "other-member",
        type,
      });
      await RequestContext.run(
        async () => {
          restoreAuthorization();
          RequestContext.set(User, createTestUser());
          RequestContext.set(SELECTED_WORKSPACE, workspace);
          RequestContext.set(
            AuthAbility,
            createAuthAbility(
              {
                user: createTestUser(),
                member: null,
                workspace,
                userPermissions: [],
                workspacePermissions: [permission],
              },
              withAuthTestFeatures({
                features: { workspace: { enabled: true } },
              }),
            ),
          );
          await expect(
            workspaceMemberService.updateWorkspaceMember(target, {
              name: "Changed",
            }),
          ).rejects.toThrow(ForbiddenException);
          await expect(
            workspaceMemberService.removeWorkspaceMember(target),
          ).rejects.toThrow(ForbiddenException);
        },
        { type: "test" },
      );
      expect(em.transactional).not.toHaveBeenCalled();
      expect(em.remove).not.toHaveBeenCalled();
    },
  );

  it.each(["entity", "id"] as const)(
    "rejects disabling the current member by %s before writing any fields",
    async (target) => {
      const { workspaceMemberService, em } = createWorkspaceServices();
      const current = Object.assign(createTestWorkspaceMember(), {
        roles: ["owner"],
      });
      const member = Object.assign(createTestWorkspaceMember(), {
        name: "Original",
      });
      em.findOne.mockResolvedValue(member);
      await RequestContext.run(
        async () => {
          restoreAuthorization();
          RequestContext.set(User, createTestUser());
          RequestContext.set(WorkspaceMember, current);
          const workspace = createTestWorkspace();
          RequestContext.set(SELECTED_WORKSPACE, workspace);
          RequestContext.set(
            AuthAbility,
            createAuthAbility(
              {
                user: createTestUser(),
                workspace,
                member: current,
                userPermissions: [],
                workspacePermissions: ["workspace-member:write"],
              },
              withAuthTestFeatures({
                features: { workspace: { enabled: true } },
              }),
            ),
          );
          await expect(
            workspaceMemberService.updateWorkspaceMember(
              target === "id" ? member.id : member,
              {
                status: "DISABLED",
                name: "Changed",
              },
            ),
          ).rejects.toThrow("You are not allowed to write this resource");
        },
        { type: "test" },
      );
      expect(member.status).toBe("ACTIVE");
      expect(member.name).toBe("Original");
      expect(em.transactional).not.toHaveBeenCalled();
      expect(em.assign).not.toHaveBeenCalled();
      expect(em.flush).not.toHaveBeenCalled();
    },
  );

  it("still allows updating the current member's profile and disabling another member", async () => {
    const { workspaceMemberService, em } = createWorkspaceServices();
    mockRlsContext(em);
    const current = createTestWorkspaceMember();
    const other = Object.assign(createTestWorkspaceMember(), {
      id: "other-member",
    });
    await RequestContext.run(
      async () => {
        restoreAuthorization();
        RequestContext.set(User, createTestUser());
        const workspace = createTestWorkspace();
        const ability = createAuthAbility(
          {
            user: createTestUser(),
            workspace,
            member: current,
            userPermissions: [],
            workspacePermissions: ["workspace-member:write"],
          },
          withAuthTestFeatures({ features: { workspace: { enabled: true } } }),
        );
        RequestContext.set(WorkspaceMember, current);
        RequestContext.set(SELECTED_WORKSPACE, workspace);
        RequestContext.set(AuthAbility, ability);
        em.findOne.mockResolvedValue(current);
        await workspaceMemberService.updateWorkspaceMember(current, {
          name: "Updated",
        });
        expect(current.name).toBe("Updated");
        RequestContext.set(AuthAbility, ability);
        em.findOne.mockResolvedValue(other);
        await workspaceMemberService.updateWorkspaceMember(other, {
          status: "DISABLED",
        });
        expect(other.status).toBe("DISABLED");
        expect(current.status).toBe("ACTIVE");
      },
      { type: "test" },
    );
  });

  it("resolves a member ID with write permission and updates only the locked row", async () => {
    const { workspaceMemberService, em, authorization } =
      createWorkspaceServices();
    const member = Object.assign(createTestWorkspaceMember(), {
      name: "Original",
    });
    const locked = Object.assign(createTestWorkspaceMember(), {
      name: "Concurrent edit",
    });
    em.findOne.mockResolvedValueOnce(member).mockResolvedValueOnce(locked);
    vi.mocked(authorization.authorize).mockImplementation((action) => {
      if (action === "read") {
        throw new ForbiddenException();
      }
    });
    await expect(
      workspaceMemberService.updateWorkspaceMember(member.id, {
        name: " Updated ",
      }),
    ).resolves.toBe(locked);
    expect(em.findOne).toHaveBeenNthCalledWith(
      1,
      WorkspaceMember,
      { id: member.id },
      { populate: ["workspace"], refresh: true },
    );
    expect(authorization.authorize).toHaveBeenNthCalledWith(
      1,
      "write",
      WorkspaceMember,
    );
    expect(authorization.authorize).toHaveBeenNthCalledWith(2, "write", member);
    expect(authorization.authorize).toHaveBeenNthCalledWith(
      3,
      "write",
      member,
      "name",
    );
    expect(authorization.authorize).toHaveBeenNthCalledWith(4, "write", locked);
    expect(authorization.authorize).toHaveBeenNthCalledWith(
      5,
      "write",
      locked,
      "name",
    );
    expect(member.name).toBe("Original");
    expect(locked.name).toBe("Updated");
    expect(em.flush).toHaveBeenCalledOnce();
  });

  it.each(["lookup", "lock"] as const)(
    "does not change roles when a member disappears at %s",
    async (stage) => {
      const { workspaceMemberService, em } = createWorkspaceServices();
      const member = createTestWorkspaceMember();
      if (stage === "lock") {
        em.findOne.mockResolvedValueOnce(member);
      }
      em.findOne.mockResolvedValue(null);
      await expect(
        workspaceMemberService.setWorkspaceMemberRoles(member.id, ["admin"]),
      ).rejects.toThrow("Workspace member not found");
      expect(member.roles).toEqual(["member"]);
      expect(em.findOne).toHaveBeenCalledTimes(stage === "lock" ? 2 : 1);
      expect(em.flush).not.toHaveBeenCalled();
    },
  );

  it.each([false, true])(
    "clears private scope after disabling the same managed member while retaining selection (workspace key=%s)",
    async (workspaceKey) => {
      const { em, workspaceMemberService } = createWorkspaceServices();
      mockRlsContext(em);
      const workspace = createTestWorkspace();
      const user = createTestUser();
      const member = Object.assign(createTestWorkspaceMember(), {
        user: user as never,
        workspace: workspace as never,
        roles: ["owner"],
      });
      em.findOne.mockResolvedValue(member);
      await RequestContext.run(
        async () => {
          RequestContext.set(User, user);
          RequestContext.set(SELECTED_WORKSPACE, workspace);
          RequestContext.set(WorkspaceMember, member);
          if (workspaceKey) {
            RequestContext.set<ApiKeyObject | null>(
              ApiKey,
              new WorkspaceApiKey(
                Object.assign(persistedEntity(new WorkspaceApiKeyEntity()), {
                  member: { id: member.id, unwrap: () => member },
                }),
              ),
            );
          }
          const contextOptions = { features: { workspace: { enabled: true } } };
          const contextManager = createTestAuthContext(em, contextOptions);
          contextManager.initialize({});
          expect(RequestContext.get(Workspace)).toBe(workspace);
          await workspaceMemberService.updateWorkspaceMember(member, {
            status: "DISABLED",
          });
          expect(RequestContext.get(SELECTED_WORKSPACE)).toBe(workspace);
          expect(RequestContext.get(WorkspaceMember)).toBeUndefined();
          expect(RequestContext.get(Workspace)).toBeUndefined();
          expect(RequestContext.get(User)).toBe(
            workspaceKey ? undefined : user,
          );
          expect(RequestContext.get(ApiKey)).toBeUndefined();
          expect(em.setSessionContext).toHaveBeenLastCalledWith({
            role: workspaceKey ? "anonymous" : "authenticated",
            variables: {
              "app.auth.user.id": workspaceKey ? "" : user.id,
              "app.auth.workspace_member.id": "",
              "app.auth.workspace.id": "",
              "app.selected.workspace.id": workspace.id,
            },
          });
        },
        { type: "test" },
      );
    },
  );

  it("assigns and replaces the configured creator role through ordinary role updates", async () => {
    const { workspaceMemberService, em } = createWorkspaceServices({
      creatorRole: "founder",
      roles: { founder: [], owner: [], member: [] },
    });
    const target = createTestWorkspaceMember();
    em.findOne.mockResolvedValue(target);
    await expect(
      workspaceMemberService.setWorkspaceMemberRoles(target, ["founder"]),
    ).resolves.toBe(target);
    expect(target.roles).toEqual(["founder"]);
    await expect(
      workspaceMemberService.setWorkspaceMemberRoles(target, ["owner"]),
    ).resolves.toBe(target);
    expect(target.roles).toEqual(["owner"]);
  });

  it("does not require the configured creator role for direct permission changes", async () => {
    const { workspaceMemberService, em } = createWorkspaceServices({
      creatorRole: "founder",
    });
    const target = createTestWorkspaceMember();
    em.findOne.mockResolvedValue(target);
    await RequestContext.run(
      async () => {
        RequestContext.set(
          WorkspaceMember,
          Object.assign(createTestWorkspaceMember(), {
            id: "actor",
            roles: ["admin"],
          }),
        );
        await expect(
          workspaceMemberService.setWorkspaceMemberPermissions(target, []),
        ).resolves.toBe(target);
      },
      { type: "test" },
    );
  });

  it("cancels pending invitations in the same transaction when adding a member", async () => {
    const { em, workspaceMemberService } = createWorkspaceServices();
    const workspace = createTestWorkspace();
    const user = Object.assign(createTestUser(), {
      email: "ALICE@example.com",
      name: "Alice",
    });
    await workspaceMemberService.addWorkspaceMember(workspace, user);
    expect(em.transactional).toHaveBeenCalledTimes(1);
    expect(em.refreshOrFail).toHaveBeenCalledWith(
      workspace,
      expect.objectContaining({
        filters: false,
        lockMode: LockMode.PESSIMISTIC_WRITE,
      }),
    );
    expect(em.nativeUpdate).toHaveBeenCalledWith(
      WorkspaceInvitation,
      { workspace, email: "alice@example.com", status: "pending" },
      { status: "canceled" },
      undefined,
    );
  });

  it("adds a member by normalized email inside the workspace permission boundary", async () => {
    const { authorization, em, workspaceMemberService } =
      createWorkspaceServices();
    const workspace = createTestWorkspace();
    const user = Object.assign(createTestUser(), {
      email: "alice@example.com",
      name: "Alice",
    });
    em.findOne.mockResolvedValueOnce(user).mockResolvedValueOnce(null);
    await expect(
      workspaceMemberService.addWorkspaceMemberByEmail(
        workspace,
        " Alice@Example.com ",
      ),
    ).resolves.toEqual(expect.objectContaining({ user, workspace }));
    expect(em.findOne).toHaveBeenNthCalledWith(
      1,
      User,
      { email: "alice@example.com" },
      { filters: false },
    );
    expect(authorization.authorize).toHaveBeenCalledWith(
      "write",
      expect.objectContaining({
        workspaceId: workspace.id,
        type: WorkspaceMemberType.USER,
      }),
    );
  });

  it("adds and updates a workspace member", async () => {
    const { em, workspaceMemberService } = createWorkspaceServices();
    const workspace = createTestWorkspace();
    const user = Object.assign(createTestUser(), {
      email: "bob@example.com",
      name: "Bob",
    });
    em.findOne.mockResolvedValue(null);
    const member = await workspaceMemberService.addWorkspaceMember(
      workspace,
      user,
      {
        permissions: ["workspace:update"],
        roles: ["admin"],
      },
    );
    expect(member).toEqual(
      expect.objectContaining({
        permissions: ["workspace:update"],
        roles: ["admin"],
        user,
        workspace,
      }),
    );
    em.findOne.mockResolvedValue(member);
    await expect(
      workspaceMemberService.updateWorkspaceMember(member, {
        status: "DISABLED",
      }),
    ).resolves.toBe(member);
    expect(member.user).toBe(user);
    expect(member.name).toBe("Bob");
    expect(member.email).toBe("bob@example.com");
    expect(member.status).toBe("DISABLED");
    await expect(
      workspaceMemberService.updateWorkspaceMember(member, {
        roles: ["member"],
      } as never),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("rejects duplicate members and missing users", async () => {
    const { em, workspaceMemberService } = createWorkspaceServices();
    const workspace = createTestWorkspace();
    const user = Object.assign(createTestUser(), {
      email: "alice@example.com",
    });
    const member = Object.assign(createTestWorkspaceMember(), {
      user,
      workspace,
    });
    em.findOne.mockResolvedValueOnce(member);
    await expect(
      workspaceMemberService.addWorkspaceMember(workspace, user),
    ).rejects.toThrow("User is already a member");
    em.findOne.mockReset();
    em.findOne.mockResolvedValueOnce(null);
    await expect(
      workspaceMemberService.addWorkspaceMemberByEmail(
        workspace,
        "missing@example.com",
      ),
    ).rejects.toThrow("User not found");
  });

  it("allows editing owner contact fields through update ability without an owner caller", async () => {
    const { workspaceMemberService, em, authorization } =
      createWorkspaceServices();
    const owner = Object.assign(createTestWorkspaceMember(), {
      roles: ["owner"],
    });
    em.findOne.mockResolvedValue(owner);
    await expect(
      workspaceMemberService.updateWorkspaceMember(owner, {
        name: "Shared owner name",
        email: "shared@example.com",
      }),
    ).resolves.toBe(owner);
    expect(authorization.authorize).toHaveBeenLastCalledWith(
      "write",
      owner,
      "email",
    );
    expect(authorization.assertCurrentWorkspaceMember).not.toHaveBeenCalled();
    expect(owner.roles).toEqual(["owner"]);
    expect(owner.name).toBe("Shared owner name");
    expect(em.flush).toHaveBeenCalledOnce();
  });

  it("does not edit owner contact fields without update ability", async () => {
    const { workspaceMemberService, em, authorization } =
      createWorkspaceServices();
    vi.mocked(authorization.authorize).mockImplementation(() => {
      throw new ForbiddenException();
    });
    await expect(
      workspaceMemberService.updateWorkspaceMember(
        Object.assign(createTestWorkspaceMember(), { roles: ["owner"] }),
        { name: "Denied" },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(em.assign).not.toHaveBeenCalled();
    expect(em.flush).not.toHaveBeenCalled();
  });

  it("rechecks update ability under a row lock before disabling a member", async () => {
    const { em, workspaceMemberService, authorization } =
      createWorkspaceServices();
    vi.spyOn(
      workspaceMemberService,
      "getCurrentWorkspaceMember",
    ).mockReturnValue(
      Object.assign(createTestWorkspaceMember(), {
        id: "actor",
        roles: ["owner"],
      }),
    );
    const workspace = createTestWorkspace();
    const staleWorkspaceMember = Object.assign(createTestWorkspaceMember(), {
      roles: ["member"],
      workspace,
    });
    const promotedWorkspaceMember = Object.assign(createTestWorkspaceMember(), {
      id: staleWorkspaceMember.id,
      roles: ["owner"],
      workspace,
    });
    em.findOne.mockResolvedValue(promotedWorkspaceMember);
    vi.mocked(authorization.authorize).mockImplementation(
      (_action, subject, field) => {
        if (subject === promotedWorkspaceMember && field === "status") {
          throw new ForbiddenException();
        }
      },
    );
    await expect(
      workspaceMemberService.updateWorkspaceMember(staleWorkspaceMember, {
        status: "DISABLED",
      }),
    ).rejects.toThrow(ForbiddenException);
    expect(em.transactional).toHaveBeenCalledTimes(1);
    expect(em.findOne).toHaveBeenCalledWith(
      WorkspaceMember,
      { id: staleWorkspaceMember.id, workspace },
      {
        lockMode: LockMode.PESSIMISTIC_WRITE,
        refresh: true,
      },
    );
    expect(promotedWorkspaceMember.status).toBe("ACTIVE");
    expect(em.assign).not.toHaveBeenCalled();
    expect(em.flush).not.toHaveBeenCalled();
  });

  it("rejects updates when the member was removed before acquiring its lock", async () => {
    const { em, workspaceMemberService } = createWorkspaceServices();
    em.findOne.mockResolvedValue(null);
    await expect(
      workspaceMemberService.updateWorkspaceMember(
        createTestWorkspaceMember(),
        {
          status: "DISABLED",
        },
      ),
    ).rejects.toThrow("Workspace member not found");
    expect(em.assign).not.toHaveBeenCalled();
    expect(em.flush).not.toHaveBeenCalled();
  });

  it("preserves omitted member fields when updating status through a DTO", async () => {
    const { em, workspaceMemberService } = createWorkspaceServices();
    const member = Object.assign(createTestWorkspaceMember(), {
      roles: ["admin"],
      permissions: ["workspace:update"],
    });
    em.findOne.mockResolvedValue(member);
    await workspaceMemberService.updateWorkspaceMember(member, {
      status: "DISABLED",
    });
    expect(member.status).toBe("DISABLED");
    expect(member.roles).toEqual(["admin"]);
    expect(member.permissions).toEqual(["workspace:update"]);
    expect(em.assign).toHaveBeenCalledWith(
      member,
      { status: "DISABLED" },
      undefined,
    );
  });

  it("edits shared member fields without changing private user fields", async () => {
    const { em, workspaceMemberService } = createWorkspaceServices();
    const user = Object.assign(createTestUser(), {
      name: "Private name",
      email: "private@example.com",
    });
    const member = Object.assign(createTestWorkspaceMember(), {
      user,
      name: "Old name",
      email: "old@example.com",
    });
    em.findOne.mockResolvedValue(member);
    await workspaceMemberService.updateWorkspaceMember(member, {
      name: " Shared name ",
      email: " Shared@Example.COM ",
    });
    expect(member.name).toBe("Shared name");
    expect(member.email).toBe("shared@example.com");
    expect(user.name).toBe("Private name");
    expect(user.email).toBe("private@example.com");
    expect(em.assign).toHaveBeenCalledWith(
      member,
      {
        name: "Shared name",
        email: "shared@example.com",
      },
      undefined,
    );
    em.findOne.mockResolvedValue(member);
    await workspaceMemberService.updateWorkspaceMember(member, {
      email: null,
      name: undefined,
    });
    expect(member.email).toBeNull();
    expect(member.name).toBe("Shared name");
    expect(user.email).toBe("private@example.com");
    expect(em.assign).toHaveBeenLastCalledWith(
      member,
      { email: null },
      undefined,
    );
  });

  it.each(["", "  ", null])(
    "rejects invalid shared member name %s before persistence",
    async (name) => {
      const { em, workspaceMemberService } = createWorkspaceServices();
      await expect(
        workspaceMemberService.updateWorkspaceMember(
          createTestWorkspaceMember(),
          {
            name,
          } as never,
        ),
      ).rejects.toThrow("WorkspaceMember name must not be empty");
      expect(em.assign).not.toHaveBeenCalled();
      expect(em.flush).not.toHaveBeenCalled();
    },
  );

  it("allows shared contact emails without querying for duplicates", async () => {
    const { em, workspaceMemberService } = createWorkspaceServices();
    const member = Object.assign(createTestWorkspaceMember(), {
      email: "old@example.com",
    });
    em.findOne
      .mockResolvedValueOnce(member)
      .mockResolvedValueOnce(createTestWorkspaceMember());
    await expect(
      workspaceMemberService.updateWorkspaceMember(member, {
        email: "occupied@example.com",
      }),
    ).resolves.toBe(member);
    expect(member.email).toBe("occupied@example.com");
    expect(em.findOne).toHaveBeenCalledTimes(1);
    expect(em.assign).toHaveBeenCalledWith(
      member,
      {
        email: "occupied@example.com",
      },
      undefined,
    );
    expect(em.flush).toHaveBeenCalledOnce();
  });

  it("reloads detached members in the auth transaction before persisting permissions", async () => {
    const { authorization, em, workspaceMemberService } =
      createWorkspaceServices();
    mockRlsContext(em);
    const detached = Object.assign(createTestWorkspaceMember(), {
      status: "DISABLED",
      roles: ["owner"],
    });
    const managed = createTestWorkspaceMember();
    em.findOne.mockResolvedValue(managed);
    await expect(
      workspaceMemberService.setWorkspaceMemberPermissions(detached, [
        "workspace:update",
      ]),
    ).resolves.toBe(managed);
    expect(em.fork).not.toHaveBeenCalled();
    expect(em.transactional).toHaveBeenCalledOnce();
    expect(em.findOne).toHaveBeenCalledWith(
      WorkspaceMember,
      { id: detached.id, workspace: detached.workspace },
      { lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true },
    );
    expect(authorization.authorize).toHaveBeenLastCalledWith(
      "set-permissions",
      managed,
    );
    expect(managed.permissions).toEqual(["workspace:update"]);
    expect(managed.status).toBe("ACTIVE");
    expect(managed.roles).toEqual(["member"]);
    expect(detached.permissions).toEqual([]);
    expect(em.persist).not.toHaveBeenCalled();
    expect(em.flush).toHaveBeenCalledOnce();
  });

  it("does not recreate a deleted member while setting permissions", async () => {
    const { em, workspaceMemberService } = createWorkspaceServices();
    em.findOne.mockResolvedValue(null);
    await expect(
      workspaceMemberService.setWorkspaceMemberPermissions(
        createTestWorkspaceMember(),
        ["workspace:update"],
      ),
    ).rejects.toThrow("Workspace member not found");
    expect(em.flush).not.toHaveBeenCalled();
  });

  it("rechecks permission access against the locked member", async () => {
    const { authorization, em, workspaceMemberService } =
      createWorkspaceServices();
    const detached = createTestWorkspaceMember();
    const managed = createTestWorkspaceMember();
    em.findOne.mockResolvedValue(managed);
    vi.mocked(authorization.authorize).mockImplementation(
      (_action, subject) => {
        if (subject === managed) {
          throw new ForbiddenException();
        }
      },
    );
    await expect(
      workspaceMemberService.setWorkspaceMemberPermissions(detached, [
        "workspace:update",
      ]),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(managed.permissions).toEqual([]);
    expect(em.flush).not.toHaveBeenCalled();
  });

  it("rechecks update ability on the locked member before changing owner roles", async () => {
    const { em, workspaceMemberService, authorization } =
      createWorkspaceServices();
    const workspace = createTestWorkspace();
    const staleWorkspaceMember = Object.assign(createTestWorkspaceMember(), {
      roles: ["member"],
      workspace,
    });
    const promotedWorkspaceMember = Object.assign(createTestWorkspaceMember(), {
      id: staleWorkspaceMember.id,
      roles: ["owner"],
      workspace,
    });
    em.findOne.mockResolvedValue(promotedWorkspaceMember);
    vi.mocked(authorization.authorize).mockImplementation(
      (_action, subject) => {
        if (subject === promotedWorkspaceMember) {
          throw new ForbiddenException();
        }
      },
    );
    await expect(
      workspaceMemberService.setWorkspaceMemberRoles(staleWorkspaceMember, [
        "admin",
      ]),
    ).rejects.toThrow(ForbiddenException);
    expect(em.findOne).toHaveBeenCalledWith(
      WorkspaceMember,
      { id: staleWorkspaceMember.id, workspace },
      { lockMode: LockMode.PESSIMISTIC_WRITE },
    );
    expect(promotedWorkspaceMember.roles).toEqual(["owner"]);
    expect(em.flush).not.toHaveBeenCalled();
  });

  it("rechecks delete ability and current identity under a row lock before removal", async () => {
    const { em, workspaceMemberService, authorization } =
      createWorkspaceServices();
    const workspace = createTestWorkspace();
    const staleWorkspaceMember = Object.assign(createTestWorkspaceMember(), {
      roles: ["member"],
      workspace,
    });
    const promotedWorkspaceMember = Object.assign(createTestWorkspaceMember(), {
      id: staleWorkspaceMember.id,
      roles: ["owner"],
      workspace,
    });
    em.findOne.mockResolvedValue(promotedWorkspaceMember);
    vi.mocked(authorization.authorize).mockImplementation(
      (_action, subject) => {
        if (subject === promotedWorkspaceMember) {
          throw new ForbiddenException();
        }
      },
    );
    vi.mocked(authorization.assertCurrentWorkspaceMember).mockImplementation(
      (member) => {
        if (member === promotedWorkspaceMember) {
          throw new ForbiddenException();
        }
      },
    );
    await expect(
      workspaceMemberService.removeWorkspaceMember(staleWorkspaceMember),
    ).rejects.toThrow(ForbiddenException);
    await RequestContext.run(
      async () => {
        const user = createTestUser();
        staleWorkspaceMember.user = user as never;
        RequestContext.set(User, user);
        await expect(
          workspaceMemberService.leaveWorkspace(staleWorkspaceMember),
        ).rejects.toThrow(ForbiddenException);
      },
      { type: "test" },
    );
    expect(em.findOne).toHaveBeenCalledWith(
      WorkspaceMember,
      { id: staleWorkspaceMember.id, workspace },
      { lockMode: LockMode.PESSIMISTIC_WRITE },
    );
    expect(em.remove).not.toHaveBeenCalled();
  });

  it("removes a member only after reloading it under a row lock", async () => {
    const { em, workspaceMemberService } = createWorkspaceServices();
    const workspace = createTestWorkspace();
    const member = Object.assign(createTestWorkspaceMember(), {
      roles: ["member"],
      workspace,
    });
    em.findOne.mockResolvedValue(member);
    await expect(
      workspaceMemberService.removeWorkspaceMember(member),
    ).resolves.toBe(member);
    expect(em.remove).toHaveBeenCalledWith(member);
  });
});
