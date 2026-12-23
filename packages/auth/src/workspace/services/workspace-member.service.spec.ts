import { LockMode } from "@mikro-orm/core";
import { Count } from "@nest-boot/graphql-connection";
import { RequestContext } from "@nest-boot/request-context";
import { ForbiddenException } from "@nestjs/common";

import { createTestAuthContext } from "../../../test/fixtures/auth-context.fixture.js";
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
import { ApiKey } from "../../api-key/entities/api-key.entity.js";
import { WorkspaceApiKey } from "../../api-key/entities/workspace-api-key.entity.js";
import type { ApiKeyRecord } from "../../api-key/types/api-key-record.type.js";
import { AuthAbility } from "../../common/auth.ability.js";
import { can } from "../../common/utils/can.util.js";
import { SELECTED_WORKSPACE } from "../../core/constants/auth.constants.js";
import { User } from "../../core/entities/user.entity.js";
import { createAuthAbility } from "../../core/utils/create-auth-ability.util.js";
import { WorkspaceMemberConnection } from "../dtos/workspace-member.connection.js";
import { Workspace } from "../entities/workspace.entity.js";
import { WorkspaceMember } from "../entities/workspace-member.entity.js";
import { WorkspaceMemberType } from "../enums/workspace-member-type.enum.js";

describe("WorkspaceMemberService", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    { roles: undefined, permissions: [], expectedRoles: ["member"] },
    { roles: [], permissions: ["workspace:update"], expectedRoles: [] },
  ])(
    "creates service accounts with workspace grants and no login user ($permissions)",
    async ({ roles, permissions, expectedRoles }) => {
      const { workspaceMemberService, em } = createWorkspaceServices();
      const workspace = createTestWorkspace();
      const member = await workspaceMemberService.addWorkspaceServiceAccount(
        workspace,
        " CI deployer ",
        { roles, permissions },
      );
      expect(member).toMatchObject({
        name: "CI deployer",
        type: WorkspaceMemberType.SERVICE_ACCOUNT,
        user: null,
        email: null,
        workspace,
        roles: expectedRoles,
        permissions,
        status: "ACTIVE",
      });
      expect(em.persist).toHaveBeenCalledWith(member);
      expect(em.nativeUpdate).not.toHaveBeenCalled();
      await expect(
        workspaceMemberService.getWorkspaceMemberUser(member),
      ).resolves.toBeNull();
    },
  );

  it.each([
    ["workspace-member:read", WorkspaceMemberType.USER],
    ["workspace-service-account:read", WorkspaceMemberType.SERVICE_ACCOUNT],
  ] as const)(
    "scopes member pagination, counts and lookup for %s",
    async (permission, type) => {
      const { workspaceMemberService, em } = createWorkspaceServices();
      const workspace = createTestWorkspace();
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
          expect(
            workspaceMemberService.getWorkspaceMemberListFilter(workspace),
          ).toEqual({
            workspace,
            type: { $in: [type] },
          });
          const count = vi
            .spyOn(WorkspaceMemberConnection, "count")
            .mockResolvedValue(Count.from(0));
          await workspaceMemberService.getWorkspaceMemberCount(workspace, {});
          expect(count).toHaveBeenCalledExactlyOnceWith(
            {},
            {
              where: { workspace, type: { $in: [type] } },
            },
          );
          await workspaceMemberService.getWorkspaceMember("target-member");
          expect(em.findOne).toHaveBeenCalledWith(
            WorkspaceMember,
            {
              id: "target-member",
              workspace,
              type: { $in: [type] },
            },
            undefined,
          );
        },
        { type: "test" },
      );
    },
  );

  it("rejects service account creation with only ordinary member write permission", async () => {
    const { workspaceMemberService, em } = createWorkspaceServices();
    const workspace = createTestWorkspace();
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
              workspacePermissions: ["workspace-member:write"],
            },
            withAuthTestFeatures({
              features: { workspace: { enabled: true } },
            }),
          ),
        );
        await expect(
          workspaceMemberService.addWorkspaceServiceAccount(workspace, "CI"),
        ).rejects.toThrow(ForbiddenException);
      },
      { type: "test" },
    );
    expect(em.transactional).not.toHaveBeenCalled();
    expect(em.persist).not.toHaveBeenCalled();
  });

  it("rejects invalid service account names before persistence", async () => {
    const { workspaceMemberService, em } = createWorkspaceServices();
    for (const name of [" ", "x".repeat(256)]) {
      await expect(
        workspaceMemberService.addWorkspaceServiceAccount(
          createTestWorkspace(),
          name,
        ),
      ).rejects.toThrow("service account name");
    }
    expect(em.persist).not.toHaveBeenCalled();
  });

  it.each([false, true])(
    "rejects a missing member with context present=%s",
    async (present) => {
      const { em } = createWorkspaceServices();
      restoreAuthorization();
      const service = createTestWorkspaceMemberService(
        em,
        { features: { workspace: { enabled: true } } },
        createTestAuthContext(em, {
          features: { workspace: { enabled: true } },
        }),
      );
      await RequestContext.run(
        async () => {
          if (present) {
            RequestContext.set(WorkspaceMember, createTestWorkspaceMember());
          }
          await expect(
            service.leaveWorkspace(undefined as unknown as WorkspaceMember),
          ).rejects.toThrow(ForbiddenException);
        },
        { type: "test" },
      );
      expect(em.transactional).not.toHaveBeenCalled();
      expect(em.remove).not.toHaveBeenCalled();
    },
  );

  it("allows the current member to leave without any workspace ability rules", async () => {
    const { em } = createWorkspaceServices();
    restoreAuthorization();
    const session = mockRlsContext(em);
    const workspace = createTestWorkspace();
    const member = Object.assign(createTestWorkspaceMember(), { workspace });
    const lockedWorkspaceMember = Object.assign(createTestWorkspaceMember(), {
      workspace,
    });
    const service = createTestWorkspaceMemberService(
      em,
      { features: { workspace: { enabled: true } } },
      createTestAuthContext(em, { features: { workspace: { enabled: true } } }),
    );
    em.findOne.mockResolvedValue(lockedWorkspaceMember);
    await RequestContext.run(
      async () => {
        RequestContext.set(SELECTED_WORKSPACE, workspace);
        RequestContext.set(WorkspaceMember, member);
        const user = createTestUser();
        member.user = user as never;
        RequestContext.set(User, user);
        RequestContext.set(AuthAbility, new AuthAbility());
        expect(can("read", workspace)).toBe(false);
        await expect(service.leaveWorkspace(member)).resolves.toBe(
          lockedWorkspaceMember,
        );
        expect(RequestContext.get(WorkspaceMember)).toBeUndefined();
        expect(RequestContext.get<Workspace | null>(SELECTED_WORKSPACE)).toBe(
          workspace,
        );
        expect(can("delete", workspace)).toBe(false);
        expect(em.setSessionContext).toHaveBeenCalledWith(
          expect.objectContaining({
            variables: expect.objectContaining({ "app.auth.workspace.id": "" }),
          }),
        );
      },
      { type: "test" },
    );
    expect(em.findOne).toHaveBeenCalledWith(
      WorkspaceMember,
      { id: member.id, workspace },
      { lockMode: LockMode.PESSIMISTIC_WRITE },
    );
    expect(em.remove).toHaveBeenCalledWith(lockedWorkspaceMember);
    expect(em.flush).toHaveBeenCalledOnce();
    expect(em.fork).not.toHaveBeenCalled();
    expect(em.getSessionContext()).toEqual(session);
  });

  it.each(["workspace", "member", "missing-member"] as const)(
    "rejects leaving with a mismatched %s identity before querying",
    async (mismatch) => {
      const { em } = createWorkspaceServices();
      restoreAuthorization();
      const workspace = createTestWorkspace();
      const member = Object.assign(createTestWorkspaceMember(), { workspace });
      const service = createTestWorkspaceMemberService(
        em,
        { features: { workspace: { enabled: true } } },
        createTestAuthContext(em, {
          features: { workspace: { enabled: true } },
        }),
      );
      await RequestContext.run(
        async () => {
          RequestContext.set(
            SELECTED_WORKSPACE,
            mismatch === "workspace"
              ? Object.assign(createTestWorkspace(), { id: "other-workspace" })
              : workspace,
          );
          if (mismatch !== "missing-member") {
            RequestContext.set(
              WorkspaceMember,
              mismatch === "member"
                ? Object.assign(createTestWorkspaceMember(), {
                    id: "other-member",
                  })
                : member,
            );
          }
          await expect(service.leaveWorkspace(member)).rejects.toThrow(
            ForbiddenException,
          );
        },
        { type: "test" },
      );
      expect(em.findOne).not.toHaveBeenCalled();
      expect(em.remove).not.toHaveBeenCalled();
    },
  );

  it("does not bypass RLS when the departing member cannot be loaded", async () => {
    const { em } = createWorkspaceServices();
    restoreAuthorization();
    const session = mockRlsContext(em);
    const workspace = createTestWorkspace();
    const member = Object.assign(createTestWorkspaceMember(), { workspace });
    const service = createTestWorkspaceMemberService(
      em,
      { features: { workspace: { enabled: true } } },
      createTestAuthContext(em, { features: { workspace: { enabled: true } } }),
    );
    em.findOne.mockResolvedValue(null);
    await RequestContext.run(
      async () => {
        RequestContext.set(SELECTED_WORKSPACE, workspace);
        RequestContext.set(WorkspaceMember, member);
        const user = createTestUser();
        member.user = user as never;
        RequestContext.set(User, user);
        await expect(service.leaveWorkspace(member)).rejects.toThrow(
          "Workspace member not found",
        );
      },
      { type: "test" },
    );
    expect(em.remove).not.toHaveBeenCalled();
    expect(em.fork).not.toHaveBeenCalled();
    expect(em.getSessionContext()).toEqual(session);
  });

  it.each(["disable", "remove", "leave"] as const)(
    "allows an authorized owner to %s without a role exception",
    async (operation) => {
      const { workspaceMemberService, em } = createWorkspaceServices();
      const member = Object.assign(createTestWorkspaceMember(), {
        roles: ["owner"],
      });
      em.findOne.mockResolvedValue(member);
      await RequestContext.run(
        async () => {
          const user = createTestUser();
          member.user = user as never;
          RequestContext.set(User, user);
          const result =
            operation === "disable"
              ? workspaceMemberService.updateWorkspaceMember(member, {
                  status: "DISABLED",
                })
              : operation === "remove"
                ? workspaceMemberService.removeWorkspaceMember(member)
                : workspaceMemberService.leaveWorkspace(member);
          await expect(result).resolves.toBe(member);
        },
        { type: "test" },
      );
      expect(em.flush).toHaveBeenCalledOnce();
    },
  );

  it("loads member users with Service checks and the injected RLS manager", async () => {
    const { workspaceMemberService, em, authorization } =
      createWorkspaceServices();
    const session = mockRlsContext(em);
    const user = Object.assign(createTestUser(), { id: "user-1" });
    const member = Object.assign(createTestWorkspaceMember(), {
      user: { id: user.id, loadOrFail: vi.fn() },
    });
    em.findOne.mockResolvedValueOnce(member).mockResolvedValueOnce(user);
    await expect(
      workspaceMemberService.getWorkspaceMemberUser(member),
    ).resolves.toBe(user);
    expect(authorization.assertCurrentWorkspace).toHaveBeenCalledWith(
      member.workspace,
    );
    expect(authorization.authorize).toHaveBeenCalledWith("read", User);
    expect(em.findOne).toHaveBeenLastCalledWith(
      User,
      { id: user.id },
      { refresh: true },
    );
    expect(member.user.loadOrFail).not.toHaveBeenCalled();
    expect(em.getSessionContext()).toEqual(session);
    expect(em.fork).not.toHaveBeenCalled();
    vi.mocked(authorization.authorize).mockImplementation(() => {
      throw new ForbiddenException();
    });
    em.findOne.mockClear();
    await expect(
      workspaceMemberService.getWorkspaceMemberUser(member),
    ).rejects.toThrow(ForbiddenException);
    expect(em.findOne).not.toHaveBeenCalled();
  });

  it("reads the browser user's own member association without selecting a workspace", async () => {
    const { workspaceMemberService, em, authorization } =
      createWorkspaceServices();
    const user = Object.assign(createTestUser(), { id: "self" });
    const member = Object.assign(createTestWorkspaceMember(), {
      user: { id: user.id },
    });
    em.findOne.mockResolvedValueOnce(member).mockResolvedValueOnce(user);
    await RequestContext.run(
      async () => {
        RequestContext.set(User, user);
        await expect(
          workspaceMemberService.getWorkspaceMemberUser(member),
        ).resolves.toBe(user);
        expect(em.findOne).toHaveBeenCalledWith(
          WorkspaceMember,
          { id: member.id, workspace: member.workspace, user: user.id },
          { refresh: true },
        );
        expect(authorization.assertCurrentWorkspace).not.toHaveBeenCalled();
        expect(authorization.authorize).not.toHaveBeenCalled();
        RequestContext.set<ApiKeyRecord | null>(
          ApiKey,
          persistedEntity(new WorkspaceApiKey()),
        );
        RequestContext.set(
          User,
          Object.assign(createTestUser(), { id: "other" }),
        );
        vi.mocked(authorization.assertCurrentWorkspace).mockImplementation(
          () => {
            throw new ForbiddenException();
          },
        );
        await expect(
          workspaceMemberService.getWorkspaceMemberUser(member),
        ).rejects.toThrow(ForbiddenException);
      },
      { type: "test" },
    );
  });

  it("returns null for absent member users and rows hidden by RLS", async () => {
    const { workspaceMemberService, em } = createWorkspaceServices();
    const member = createTestWorkspaceMember();
    em.findOne.mockResolvedValueOnce(member).mockResolvedValueOnce(null);
    await expect(
      workspaceMemberService.getWorkspaceMemberUser(member),
    ).resolves.toBeNull();
    await expect(
      workspaceMemberService.getWorkspaceMemberUser(member),
    ).resolves.toBeNull();
    expect(em.findOne).toHaveBeenCalledTimes(2);
  });

  it("reads members with the scoped manager", async () => {
    const { workspaceMemberService, em } = createWorkspaceServices();
    const context = mockRlsContext(em);
    em.findOne.mockResolvedValue(null);
    await RequestContext.run(
      async () => {
        RequestContext.set(SELECTED_WORKSPACE, createTestWorkspace());
        await expect(
          workspaceMemberService.getWorkspaceMember("hidden"),
        ).resolves.toBeNull();
      },
      { type: "test" },
    );
    expect(em.fork).not.toHaveBeenCalled();
    expect(em.getSessionContext()).toEqual(context);
  });

  it("authorizes member pagination before returning the selected workspace filter", () => {
    const { workspaceMemberService, authorization, em } =
      createWorkspaceServices();
    const workspace = createTestWorkspace();
    expect(
      workspaceMemberService.getWorkspaceMemberListFilter(workspace),
    ).toEqual({
      workspace,
    });
    expect(authorization.assertCurrentWorkspace).toHaveBeenCalledWith(
      workspace,
    );
    expect(authorization.authorize).toHaveBeenCalledWith(
      "read",
      WorkspaceMember,
    );
    vi.mocked(authorization.authorize).mockImplementation(() => {
      throw new ForbiddenException();
    });
    expect(() =>
      workspaceMemberService.getWorkspaceMemberListFilter(workspace),
    ).toThrow(ForbiddenException);
    expect(em.find).not.toHaveBeenCalled();
  });

  it("rejects member reads without a request context before querying", async () => {
    const { workspaceMemberService, em } = createWorkspaceServices();
    await expect(
      workspaceMemberService.getWorkspaceMember("member-1"),
    ).rejects.toThrow(ForbiddenException);
    expect(em.findOne).not.toHaveBeenCalled();
  });

  it("rejects member reads without a selected workspace before querying", async () => {
    const { workspaceMemberService, em } = createWorkspaceServices();
    await RequestContext.run(
      async () => {
        await expect(
          workspaceMemberService.getWorkspaceMember("member-1"),
        ).rejects.toThrow(ForbiddenException);
      },
      { type: "test" },
    );
    expect(em.findOne).not.toHaveBeenCalled();
  });

  it("checks workspace read ability before querying a member", async () => {
    const { workspaceMemberService, em, authorization } =
      createWorkspaceServices();
    vi.mocked(authorization.authorize).mockImplementation(() => {
      throw new ForbiddenException();
    });
    await RequestContext.run(
      async () => {
        RequestContext.set(SELECTED_WORKSPACE, createTestWorkspace());
        await expect(
          workspaceMemberService.getWorkspaceMember("member-1"),
        ).rejects.toThrow(ForbiddenException);
      },
      { type: "test" },
    );
    expect(em.findOne).not.toHaveBeenCalled();
  });

  it("does not reuse a previous request's workspace for member reads", async () => {
    const { workspaceMemberService, em } = createWorkspaceServices();
    for (const id of ["workspace-1", "workspace-2"]) {
      const workspace = Object.assign(createTestWorkspace(), { id });
      await RequestContext.run(
        async () => {
          RequestContext.set(SELECTED_WORKSPACE, workspace);
          await workspaceMemberService.getWorkspaceMember("member-1");
          expect(em.findOne).toHaveBeenLastCalledWith(
            WorkspaceMember,
            {
              id: "member-1",
              workspace,
            },
            undefined,
          );
        },
        { type: "test" },
      );
    }
  });

  it("enforces self-removal rules without a resolver", async () => {
    const { workspaceMemberService, em } = createWorkspaceServices();
    await RequestContext.run(
      async () => {
        const actor = Object.assign(createTestWorkspaceMember(), {
          id: "actor",
          roles: ["admin"],
        });
        RequestContext.set(WorkspaceMember, actor);
        await expect(
          workspaceMemberService.removeWorkspaceMember(actor),
        ).rejects.toThrow("You are not allowed to remove yourself");
        expect(em.flush).not.toHaveBeenCalled();
      },
      { type: "test" },
    );
  });

  it("rejects workspace resources outside the selected request context", async () => {
    const { authorization, em, workspaceMemberService } =
      createWorkspaceServices();
    const workspace = createTestWorkspace();
    vi.mocked(authorization.assertCurrentWorkspace).mockImplementation(() => {
      throw new ForbiddenException();
    });
    await expect(
      workspaceMemberService.getWorkspaceMemberConnectionByWorkspace(
        workspace,
        {},
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(em.find).not.toHaveBeenCalled();
  });

  it("authorizes the exact membership email lookup before accessing private users", async () => {
    const { em, workspaceMemberService, authorization } =
      createWorkspaceServices();
    const workspace = createTestWorkspace();
    const user = createTestUser();
    em.findOne.mockResolvedValue(user);
    await expect(
      workspaceMemberService.getUserForWorkspaceMembership(
        workspace,
        " Person@Example.COM ",
      ),
    ).resolves.toBe(user);
    expect(em.findOne).toHaveBeenCalledWith(
      User,
      { email: "person@example.com" },
      { filters: false },
    );
    em.findOne.mockClear();
    vi.mocked(authorization.authorize).mockImplementation(() => {
      throw new ForbiddenException();
    });
    await expect(
      workspaceMemberService.getUserForWorkspaceMembership(
        workspace,
        "person@example.com",
      ),
    ).rejects.toThrow(ForbiddenException);
    expect(em.findOne).not.toHaveBeenCalled();
  });

  it("finds members by identifier only in the request's selected workspace", async () => {
    const { em, workspaceMemberService, authorization } =
      createWorkspaceServices();
    const workspace = createTestWorkspace();
    const member = createTestWorkspaceMember();
    em.findOne.mockResolvedValue(member);
    await RequestContext.run(
      async () => {
        RequestContext.set(SELECTED_WORKSPACE, workspace);
        await expect(
          workspaceMemberService.getWorkspaceMember(member.id),
        ).resolves.toBe(member);
      },
      { type: "test" },
    );
    expect(authorization.assertCurrentWorkspace).toHaveBeenCalledWith(
      workspace,
    );
    expect(authorization.authorize).toHaveBeenCalledWith(
      "read",
      WorkspaceMember,
    );
    expect(em.findOne).toHaveBeenCalledWith(
      WorkspaceMember,
      {
        id: member.id,
        workspace,
      },
      undefined,
    );
  });

  it("checks flattened member permissions regardless of role", () => {
    const { workspaceMemberService } = createWorkspaceServices();
    const owner = Object.assign(createTestWorkspaceMember(), {
      permissions: ["project:read", "project:update"],
      roles: ["owner"],
    });
    expect(
      workspaceMemberService.hasPermissions(owner, {
        permissions: { project: ["read", "update"] },
      }),
    ).toBe(true);
    expect(
      workspaceMemberService.hasPermissions(owner, {
        permissions: { project: ["delete"] },
      }),
    ).toBe(false);
  });

  it("rejects an externally owned transaction before deleting the membership", async () => {
    const { em } = createWorkspaceServices();
    restoreAuthorization();
    em.isInTransaction.mockReturnValue(true);
    const workspace = createTestWorkspace();
    const member = Object.assign(createTestWorkspaceMember(), { workspace });
    const service = createTestWorkspaceMemberService(
      em,
      { features: { workspace: { enabled: true } } },
      createTestAuthContext(em, { features: { workspace: { enabled: true } } }),
    );
    await RequestContext.run(
      async () => {
        RequestContext.set(SELECTED_WORKSPACE, workspace);
        RequestContext.set(WorkspaceMember, member);
        const user = createTestUser();
        member.user = user as never;
        RequestContext.set(User, user);
        await expect(service.leaveWorkspace(member)).rejects.toThrow(
          "outside an active transaction",
        );
        expect(RequestContext.get(WorkspaceMember)).toBe(member);
      },
      { type: "test" },
    );
    expect(em.transactional).not.toHaveBeenCalled();
    expect(em.remove).not.toHaveBeenCalled();
  });
});
