import { LockMode, UniqueConstraintViolationException } from "@mikro-orm/core";
import { RequestContext } from "@nest-boot/request-context";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";

import {
  createTestUser,
  createTestWorkspace,
  createTestWorkspaceInvitation,
  createTestWorkspaceMember,
  createWorkspaceServices,
} from "../../../test/fixtures/workspace-service.fixture.js";
import { ApiKey } from "../../api-key/entities/api-key.entity.js";
import { UserApiKey } from "../../api-key/entities/user-api-key.entity.js";
import { WorkspaceApiKey } from "../../api-key/entities/workspace-api-key.entity.js";
import type { ApiKeyRecord } from "../../api-key/types/api-key-record.type.js";
import { SELECTED_WORKSPACE } from "../../core/constants/auth.constants.js";
import { User } from "../../core/entities/user.entity.js";
import { WorkspaceConnection } from "../dtos/workspace.connection.js";
import { WorkspaceMemberConnection } from "../dtos/workspace-member.connection.js";
import { Workspace } from "../entities/workspace.entity.js";
import { WorkspaceMember } from "../entities/workspace-member.entity.js";

describe("WorkspaceService and cross-domain coordination", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(["update", "delete"] as const)(
    "rejects platform %s of the selected workspace in an external transaction before writing",
    async (operation) => {
      const { workspaceService, em } = createWorkspaceServices();
      const workspace = createTestWorkspace();
      em.isInTransaction.mockReturnValue(true);
      await RequestContext.run(
        async () => {
          RequestContext.set(SELECTED_WORKSPACE, workspace);
          await expect(
            operation === "update"
              ? workspaceService.updateWorkspace(workspace.id, {
                  name: "Denied",
                })
              : workspaceService.deleteWorkspace(workspace.id),
          ).rejects.toThrow(
            "Change the current workspace outside an active transaction",
          );
          expect(em.findOne).not.toHaveBeenCalled();
          expect(em.transactional).not.toHaveBeenCalled();
          expect(em.flush).not.toHaveBeenCalled();
          expect(em.remove).not.toHaveBeenCalled();
          expect(RequestContext.get<Workspace | null>(SELECTED_WORKSPACE)).toBe(
            workspace,
          );
        },
        { type: "test" },
      );
    },
  );

  it.each(["update", "delete"] as const)(
    "allows platform %s of another workspace in an external transaction",
    async (operation) => {
      const { workspaceService, em } = createWorkspaceServices();
      const current = createTestWorkspace();
      const target = Object.assign(new Workspace(), {
        id: "other",
        name: "Other",
      });
      em.isInTransaction.mockReturnValue(true);
      em.findOne.mockResolvedValue(target);
      await RequestContext.run(
        async () => {
          RequestContext.set(SELECTED_WORKSPACE, current);
          await expect(
            operation === "update"
              ? workspaceService.updateWorkspace(target.id, {
                  name: "Updated",
                })
              : workspaceService.deleteWorkspace(target.id),
          ).resolves.toBe(target);
          if (operation === "delete") {
            expect(em.nativeDelete).toHaveBeenCalledExactlyOnceWith(
              Workspace,
              { id: target.id },
              undefined,
            );
          }
          expect(RequestContext.get<Workspace | null>(SELECTED_WORKSPACE)).toBe(
            current,
          );
        },
        { type: "test" },
      );
    },
  );

  it("paginates authorized workspace memberships and members inside the service", async () => {
    const { workspaceService, workspaceMemberService, em, authorization } =
      createWorkspaceServices();
    const user = createTestUser();
    const workspace = createTestWorkspace();
    const result = { edges: [], pageInfo: {} };
    const find = vi
      .spyOn(WorkspaceConnection, "find")
      .mockResolvedValue(result as never);
    const findMembers = vi
      .spyOn(WorkspaceMemberConnection, "find")
      .mockResolvedValue(result as never);
    const subquery = {
      select: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      toRaw: vi.fn().mockReturnThis(),
    };
    Object.assign(em, { createQueryBuilder: vi.fn(() => subquery) });
    const args = { first: 10, after: "cursor" };
    try {
      await expect(
        workspaceService.getWorkspaceConnectionByUser(user, args),
      ).resolves.toBe(result);
      expect(subquery.where).toHaveBeenCalledWith({
        status: "ACTIVE",
        user: user.id,
      });
      expect(find).toHaveBeenLastCalledWith(args, {
        where: { id: { $in: subquery } },
      });
      await expect(
        workspaceMemberService.getWorkspaceMemberConnectionByWorkspace(
          workspace,
          args,
        ),
      ).resolves.toBe(result);
      expect(findMembers).toHaveBeenLastCalledWith(args, {
        where: { workspace },
      });
      expect(authorization.assertCurrentWorkspace).toHaveBeenCalledWith(
        workspace,
      );
      expect(authorization.authorize).toHaveBeenCalledWith(
        "read",
        WorkspaceMember,
      );
      find.mockClear();
      findMembers.mockClear();
      vi.mocked(authorization.assertUserSession).mockImplementation(() => {
        throw new ForbiddenException();
      });
      vi.mocked(authorization.assertCurrentWorkspace).mockImplementation(() => {
        throw new ForbiddenException();
      });
      await expect(
        workspaceService.getWorkspaceConnectionByUser(user, args),
      ).rejects.toBeInstanceOf(ForbiddenException);
      await expect(
        workspaceMemberService.getWorkspaceMemberConnectionByWorkspace(
          workspace,
          args,
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(find).not.toHaveBeenCalled();
      expect(findMembers).not.toHaveBeenCalled();
    } finally {
      find.mockRestore();
      findMembers.mockRestore();
    }
  });

  it("only returns a workspace to its active user member", async () => {
    const { workspaceService, em, authorization } = createWorkspaceServices();
    const workspace = createTestWorkspace();
    const user = createTestUser();
    em.findOne
      .mockResolvedValueOnce(workspace)
      .mockResolvedValueOnce(createTestWorkspaceMember());
    await expect(
      workspaceService.getUserWorkspace(workspace.id, user),
    ).resolves.toBe(workspace);
    expect(authorization.assertCurrentUser).toHaveBeenCalledWith(user);
    em.findOne
      .mockResolvedValueOnce(workspace)
      .mockResolvedValueOnce(createTestWorkspaceMember());
    await expect(
      workspaceService.getUserWorkspaceBySlug(" acme ", user),
    ).resolves.toBe(workspace);
    expect(em.findOne).toHaveBeenCalledWith(
      Workspace,
      { slug: "acme" },
      undefined,
    );
    em.count = vi.fn().mockResolvedValueOnce(1).mockResolvedValueOnce(0);
    await expect(workspaceService.slugExists(" acme ", user)).resolves.toBe(
      true,
    );
    await expect(workspaceService.slugExists("available", user)).resolves.toBe(
      false,
    );
    expect(em.count).toHaveBeenCalledWith(Workspace, { slug: "acme" }, {});
    expect(authorization.authorize).toHaveBeenCalledWith("create", Workspace);
    await expect(
      workspaceService.getUserWorkspaceBySlug("invalid/slug", user),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      workspaceService.slugExists("invalid/slug", user),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(em.count).toHaveBeenCalledTimes(2);
    em.findOne.mockResolvedValueOnce(workspace).mockResolvedValueOnce(null);
    await expect(
      workspaceService.getUserWorkspace(workspace.id, user),
    ).resolves.toBeNull();
    em.findOne.mockResolvedValueOnce(null);
    await expect(
      workspaceService.getUserWorkspace("missing", user),
    ).resolves.toBeNull();
    await RequestContext.run(
      async () => {
        RequestContext.set(SELECTED_WORKSPACE, workspace);
        RequestContext.set<ApiKeyRecord | null>(ApiKey, new UserApiKey());
        em.findOne.mockResolvedValueOnce(workspace);
        vi.mocked(authorization.assertUserSession).mockClear();
        await expect(
          workspaceService.getUserWorkspaceBySlug("acme", user),
        ).resolves.toBe(workspace);
        expect(em.findOne).toHaveBeenLastCalledWith(
          Workspace,
          {
            $and: [{ slug: "acme" }, { id: workspace.id }],
          },
          undefined,
        );
        expect(authorization.assertUserSession).not.toHaveBeenCalled();
      },
      { type: "test" },
    );
  });

  it("validates the current workspace and membership inside the service", async () => {
    const { workspaceService, workspaceMemberService } =
      createWorkspaceServices();
    expect(workspaceService.getCurrentWorkspace()).toBeNull();
    expect(workspaceMemberService.getCurrentWorkspaceMember()).toBeNull();
    await RequestContext.run(
      () => {
        const workspace = createTestWorkspace();
        const user = createTestUser();
        RequestContext.set(SELECTED_WORKSPACE, workspace);
        RequestContext.set(User, user);
        expect(() => workspaceService.getCurrentWorkspace()).toThrow(
          ForbiddenException,
        );
        const apiKey = new WorkspaceApiKey();
        RequestContext.set<ApiKeyRecord | null>(ApiKey, apiKey);
        expect(() => workspaceService.getCurrentWorkspace()).toThrow(
          "The API key owner is not a member of this workspace",
        );
        expect(() =>
          workspaceMemberService.getCurrentWorkspaceMember(),
        ).toThrow(ForbiddenException);
        const member = Object.assign(createTestWorkspaceMember(), { user });
        Object.assign(apiKey, { member });
        RequestContext.set(WorkspaceMember, member);
        expect(workspaceMemberService.getCurrentWorkspaceMember()).toBe(member);
        expect(workspaceService.getCurrentWorkspace()).toBe(workspace);
        member.status = "DISABLED";
        expect(() =>
          workspaceMemberService.getCurrentWorkspaceMember(),
        ).toThrow(ForbiddenException);
        expect(() => workspaceService.getCurrentWorkspace()).toThrow(
          ForbiddenException,
        );
      },
      { type: "test" },
    );
  });

  it.each(["member", "invitation", "delete"] as const)(
    "rechecks deleted workspace state under a row lock before %s",
    async (operation) => {
      const sendWorkspaceInvitationEmail = vi.fn();
      const {
        workspaceMemberService,
        workspaceInvitationService,
        workspaceService,
        em,
      } = createWorkspaceServices({ sendWorkspaceInvitationEmail });
      const workspace = createTestWorkspace();
      const user = Object.assign(createTestUser(), {
        email: "alice@example.com",
      });
      em.refreshOrFail.mockRejectedValue(
        new NotFoundException("Workspace not found"),
      );
      const operations = {
        member: () =>
          workspaceMemberService.addWorkspaceMember(workspace, user),
        invitation: () =>
          workspaceInvitationService.createWorkspaceInvitation(
            workspace,
            user,
            {
              email: "invitee@example.com",
            },
          ),
        delete: () => workspaceService.deleteWorkspace(workspace),
      };
      await expect(operations[operation]()).rejects.toThrow(
        "Workspace not found",
      );
      if (operation === "delete") {
        expect(em.findOne).toHaveBeenCalledWith(
          Workspace,
          { id: workspace.id },
          { refresh: true, lockMode: LockMode.PESSIMISTIC_WRITE },
        );
        expect(em.nativeDelete).not.toHaveBeenCalled();
      } else {
        expect(em.refreshOrFail).toHaveBeenCalledWith(
          workspace,
          expect.objectContaining({
            filters: false,
            lockMode: LockMode.PESSIMISTIC_WRITE,
          }),
        );
      }
      expect(em.create).not.toHaveBeenCalled();
      expect(em.nativeUpdate).not.toHaveBeenCalled();
      expect(em.flush).not.toHaveBeenCalled();
      expect(sendWorkspaceInvitationEmail).not.toHaveBeenCalled();
    },
  );

  it("creates a workspace and its owner membership atomically", async () => {
    const { em, workspaceService } = createWorkspaceServices();
    const user = Object.assign(createTestUser(), {
      id: "user-1",
      email: "alice@example.com",
      name: "Alice",
    });
    const workspace = await workspaceService.createWorkspace(user, {
      name: "Acme",
      slug: "acme",
    });
    expect(em.create).toHaveBeenNthCalledWith(
      1,
      Workspace,
      {
        name: "Acme",
        slug: "acme",
      },
      undefined,
    );
    expect(em.create).toHaveBeenNthCalledWith(
      2,
      WorkspaceMember,
      expect.objectContaining({
        roles: ["owner"],
        status: "ACTIVE",
        user: user.id,
        workspace,
      }),
      undefined,
    );
    expect(em.persist).toHaveBeenCalledTimes(2);
    expect(em.flush).toHaveBeenCalledTimes(1);
    expect(em.transactional).toHaveBeenCalledTimes(1);
    const generated = await workspaceService.createWorkspace(user, {
      name: "Generated",
    });
    expect(generated.slug).toHaveLength(30);
    expect(generated.slug).toMatch(/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/);
    await expect(
      workspaceService.createWorkspace(user, {
        name: "Invalid",
        slug: "invalid/slug",
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(em.flush).toHaveBeenCalledTimes(2);
    em.flush.mockRejectedValueOnce(
      new UniqueConstraintViolationException(new Error("duplicate")),
    );
    await expect(
      workspaceService.createWorkspace(user, {
        name: "Duplicate",
        slug: "acme",
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it("uses configured creator and default member roles", async () => {
    const { em, workspaceService, workspaceMemberService } =
      createWorkspaceServices({
        creatorRole: "founder",
        defaultRole: "viewer",
        permissions: [],
        roles: { founder: [], viewer: [] },
      });
    const user = Object.assign(createTestUser(), {
      email: "alice@example.com",
      name: "Alice",
    });
    await workspaceService.createWorkspace(user, {
      name: "Acme",
      slug: "acme",
    });
    em.findOne.mockResolvedValueOnce(null);
    await workspaceMemberService.addWorkspaceMember(
      createTestWorkspace(),
      user,
    );
    expect(em.create).toHaveBeenNthCalledWith(
      2,
      WorkspaceMember,
      expect.objectContaining({ roles: ["founder"] }),
      undefined,
    );
    expect(em.create).toHaveBeenNthCalledWith(
      3,
      WorkspaceMember,
      expect.objectContaining({ roles: ["viewer"] }),
      undefined,
    );
    expect(
      workspaceMemberService.getEffectiveWorkspaceMemberPermissions(
        Object.assign(createTestWorkspaceMember(), { roles: undefined }),
      ),
    ).toEqual([]);
  });

  it("updates mutable workspace fields", async () => {
    const { authorization, em, workspaceService } = createWorkspaceServices();
    const workspace = createTestWorkspace();
    em.findOne.mockResolvedValue(workspace);
    await expect(
      workspaceService.updateWorkspace(workspace, { name: "Renamed" }),
    ).resolves.toBe(workspace);
    expect(em.assign).toHaveBeenCalledWith(
      workspace,
      { name: "Renamed" },
      { ignoreUndefined: true },
    );
    expect(em.flush).toHaveBeenCalledTimes(1);
    expect(authorization.assertCurrentWorkspace).toHaveBeenCalledWith({
      id: workspace.id,
    });
    await expect(
      workspaceService.updateWorkspace(workspace, { slug: "invalid/slug" }),
    ).rejects.toBeInstanceOf(BadRequestException);
    em.flush.mockRejectedValueOnce(
      new UniqueConstraintViolationException(new Error("duplicate")),
    );
    await expect(
      workspaceService.updateWorkspace(workspace.id, { slug: "taken-slug" }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it("rejects deletion in an outer transaction and leaves the scope unchanged after a failed commit", async () => {
    const { em, workspaceService } = createWorkspaceServices();
    const workspace = createTestWorkspace();
    em.findOne.mockResolvedValue(workspace);
    await RequestContext.run(
      async () => {
        RequestContext.set(SELECTED_WORKSPACE, workspace);
        const key = new WorkspaceApiKey();
        RequestContext.set<ApiKeyRecord | null>(ApiKey, key);
        em.transactional.mockImplementationOnce(async (callback) => {
          await callback(em);
          throw new Error("Commit failed");
        });
        await expect(
          workspaceService.deleteWorkspace(workspace),
        ).rejects.toThrow("Commit failed");
        expect(RequestContext.get<Workspace | null>(SELECTED_WORKSPACE)).toBe(
          workspace,
        );
        expect(RequestContext.get(ApiKey)).toBe(key);
        expect(em.setSessionContext).not.toHaveBeenCalled();
      },
      { type: "test" },
    );
  });

  it("finds workspaces and memberships through the public lookup APIs", async () => {
    const { em, workspaceService, workspaceMemberService } =
      createWorkspaceServices();
    const workspace = createTestWorkspace();
    const user = createTestUser();
    const member = Object.assign(createTestWorkspaceMember(), { workspace });
    em.findOne.mockResolvedValueOnce(workspace).mockResolvedValueOnce(member);
    em.find.mockResolvedValue([member]);
    await RequestContext.run(
      async () => {
        RequestContext.set(SELECTED_WORKSPACE, workspace);
        await expect(
          workspaceService.findOne({ id: workspace.id }),
        ).resolves.toBe(workspace);
      },
      { type: "test" },
    );
    await expect(
      workspaceMemberService.getWorkspaceMemberByUser(workspace, user),
    ).resolves.toBe(member);
    expect(em.findOne).toHaveBeenNthCalledWith(
      1,
      Workspace,
      {
        $and: [{ id: workspace.id }, { id: workspace.id }],
      },
      undefined,
    );
    expect(em.findOne).toHaveBeenNthCalledWith(
      2,
      WorkspaceMember,
      {
        status: "ACTIVE",
        user,
        workspace,
      },
      undefined,
    );
  });

  it("allows creator roles when adding members and inviting users", async () => {
    const { em, workspaceMemberService, workspaceInvitationService } =
      createWorkspaceServices();
    const workspace = createTestWorkspace();
    const inviter = Object.assign(createTestUser(), {
      email: "owner@example.com",
      name: "Owner",
    });
    const user = Object.assign(createTestUser(), {
      email: "alice@example.com",
      name: "Alice",
    });
    em.findOne.mockResolvedValue(null);
    await expect(
      workspaceMemberService.addWorkspaceMember(workspace, user, {
        roles: ["owner"],
      }),
    ).resolves.toMatchObject({ roles: ["owner"] });
    await expect(
      workspaceInvitationService.createWorkspaceInvitation(workspace, inviter, {
        email: user.email,
        roles: ["owner"],
      }),
    ).resolves.toMatchObject({ roles: ["owner"] });
    const invitation = Object.assign(createTestWorkspaceInvitation(), {
      email: user.email,
      expiresAt: new Date(Date.now() + 60000),
      roles: ["owner"],
      status: "PENDING" as const,
      workspace,
    });
    em.findOne.mockReset();
    em.findOne.mockResolvedValueOnce(invitation).mockResolvedValueOnce(null);
    await expect(
      workspaceInvitationService.acceptWorkspaceInvitation(user, invitation.id),
    ).resolves.toMatchObject({ member: { roles: ["owner"] } });
  });

  it("rejects invalid invitation state transitions and missing members", async () => {
    const { em, workspaceInvitationService, workspaceMemberService } =
      createWorkspaceServices();
    const workspace = createTestWorkspace();
    const user = Object.assign(createTestUser(), {
      email: "alice@example.com",
    });
    const completed = Object.assign(createTestWorkspaceInvitation(), {
      email: user.email,
      status: "ACCEPTED" as const,
      workspace,
    });
    await expect(
      workspaceInvitationService.cancelWorkspaceInvitation(completed),
    ).rejects.toThrow("Workspace invitation is not pending");
    await expect(
      workspaceInvitationService.rejectWorkspaceInvitation(user, completed),
    ).rejects.toThrow("Workspace invitation is not pending");
    const addressedToAnotherUser = Object.assign(
      createTestWorkspaceInvitation(),
      {
        email: "other@example.com",
        status: "PENDING" as const,
        workspace,
      },
    );
    await expect(
      workspaceInvitationService.rejectWorkspaceInvitation(
        user,
        addressedToAnotherUser,
      ),
    ).rejects.toThrow("Workspace invitation belongs to another email address");
    const member = Object.assign(createTestWorkspaceMember(), {
      roles: ["member"],
      workspace,
    });
    em.findOne.mockResolvedValue(null);
    await expect(
      workspaceMemberService.removeWorkspaceMember(member),
    ).rejects.toThrow("Workspace member not found");
  });

  it("rejects current workspace profile updates inside an outer transaction", async () => {
    const { workspaceService, em } = createWorkspaceServices();
    const workspace = createTestWorkspace();
    em.isInTransaction.mockReturnValue(true);
    await RequestContext.run(
      async () => {
        RequestContext.set(SELECTED_WORKSPACE, workspace);
        await expect(
          workspaceService.updateWorkspace(workspace, { name: "Locked" }),
        ).rejects.toThrow("outside an active transaction");
        expect(workspace.name).toBe("Acme");
        expect(em.assign).not.toHaveBeenCalled();
        expect(em.flush).not.toHaveBeenCalled();
      },
      { type: "test" },
    );
  });
});
