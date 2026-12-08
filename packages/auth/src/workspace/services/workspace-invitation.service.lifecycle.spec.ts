import { LockMode, UniqueConstraintViolationException } from "@mikro-orm/core";
import { ForbiddenException, NotFoundException } from "@nestjs/common";

import { withIdentity } from "../../../test/fixtures/conditional-authorization.fixture.js";
import { persistedEntity } from "../../../test/fixtures/persisted-entity.fixture.js";
import {
  createTestUser,
  createTestWorkspace,
  createTestWorkspaceInvitation,
  createTestWorkspaceMember,
  createWorkspaceServices,
} from "../../../test/workspace-service.fixture.js";
import { User } from "../../core/entities/user.entity.js";
import { WorkspaceInvitation } from "../entities/workspace-invitation.entity.js";
import { WorkspaceMember } from "../entities/workspace-member.entity.js";

describe("WorkspaceInvitationService lifecycle", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([false, true])(
    "only allows externally transactional invitation creation without email delivery (configured=%s)",
    async (configured) => {
      const sendWorkspaceInvitationEmail = vi.fn().mockResolvedValue(undefined);
      const { workspaceInvitationService, em } = createWorkspaceServices(
        configured ? { sendWorkspaceInvitationEmail } : {},
      );
      em.isInTransaction.mockReturnValue(true);
      em.findOne.mockImplementation((entity) =>
        Promise.resolve(
          entity === WorkspaceMember ? createTestWorkspaceMember() : null,
        ),
      );
      const create = workspaceInvitationService.createWorkspaceInvitation(
        createTestWorkspace(),
        createTestUser(),
        { email: "invited@example.com" },
      );
      if (configured) {
        await expect(create).rejects.toThrow("outside an active transaction");
        expect(em.transactional).not.toHaveBeenCalled();
        expect(em.findOne).not.toHaveBeenCalled();
        expect(em.persist).not.toHaveBeenCalled();
      } else {
        await expect(create).resolves.toMatchObject({
          email: "invited@example.com",
          status: "pending",
        });
        expect(em.transactional).toHaveBeenCalledOnce();
      }
      expect(sendWorkspaceInvitationEmail).not.toHaveBeenCalled();
    },
  );
  it("resolves the latest invitee identity only after locking the workspace", async () => {
    const { workspaceInvitationService, em } = createWorkspaceServices();
    let locked = false;
    em.refreshOrFail.mockImplementation((entity) => {
      locked = true;
      return Promise.resolve(entity);
    });
    em.findOne.mockImplementation((entity) => {
      if (entity === User) {
        return Promise.resolve(
          locked
            ? Object.assign(persistedEntity(new User()), { id: "new-member" })
            : null,
        );
      }
      if (entity === WorkspaceMember) {
        return Promise.resolve(createTestWorkspaceMember());
      }
      return Promise.resolve(null);
    });
    await expect(
      workspaceInvitationService.createWorkspaceInvitation(
        createTestWorkspace(),
        createTestUser(),
        {
          email: "new@example.com",
          roles: ["member"],
        },
      ),
    ).rejects.toThrow("User is already a member");
    expect(em.persist).not.toHaveBeenCalled();
  });
  it.each([
    [
      "cancellation",
      { status: "canceled" },
      "Workspace invitation is not pending",
    ],
    [
      "expiration",
      { expiresAt: new Date(0) },
      "Workspace invitation has expired",
    ],
    [
      "recipient change",
      { email: "other@example.com" },
      "Workspace invitation belongs to another email address",
    ],
  ])(
    "locks workspace before invitation and rechecks a concurrent %s",
    async (_change, changes, message) => {
      const { workspaceInvitationService, em } = createWorkspaceServices();
      const workspace = createTestWorkspace();
      const user = Object.assign(createTestUser(), {
        email: "alice@example.com",
      });
      const invitation = Object.assign(createTestWorkspaceInvitation(), {
        email: user.email,
        workspace,
        status: "pending",
        expiresAt: new Date(Date.now() + 60000),
      });
      em.findOne.mockResolvedValueOnce(invitation);
      em.refreshOrFail.mockImplementation((entity) => {
        if (entity === invitation) {
          Object.assign(invitation, changes);
        }
        return Promise.resolve(entity);
      });
      await expect(
        workspaceInvitationService.acceptWorkspaceInvitation(
          user,
          invitation.id,
        ),
      ).rejects.toThrow(message);
      expect(em.refreshOrFail).toHaveBeenNthCalledWith(
        1,
        workspace,
        expect.objectContaining({ lockMode: LockMode.PESSIMISTIC_WRITE }),
      );
      expect(em.refreshOrFail).toHaveBeenNthCalledWith(
        2,
        invitation,
        expect.objectContaining({ lockMode: LockMode.PESSIMISTIC_WRITE }),
      );
      expect(em.create).not.toHaveBeenCalled();
      expect(em.persist).not.toHaveBeenCalled();
      expect(em.flush).not.toHaveBeenCalled();
    },
  );
  it("uses the configured default role for invitations", async () => {
    const { em, workspaceInvitationService } = createWorkspaceServices({
      creatorRole: "founder",
      defaultRole: "viewer",
      permissions: [],
      roles: { founder: [], viewer: [] },
    });
    const workspace = createTestWorkspace();
    const inviter = Object.assign(createTestUser(), {
      email: "owner@example.com",
      name: "Owner",
    });
    em.findOne.mockResolvedValue(null);
    const invitation =
      await workspaceInvitationService.createWorkspaceInvitation(
        workspace,
        inviter,
        {
          email: "alice@example.com",
        },
      );
    expect(invitation.roles).toEqual(["viewer"]);
    expect(em.create).toHaveBeenCalledWith(
      WorkspaceInvitation,
      expect.objectContaining({ roles: ["viewer"] }),
    );
  });
  it("creates and accepts an email-bound invitation", async () => {
    const { em, workspaceInvitationService } = createWorkspaceServices();
    const workspace = createTestWorkspace();
    const inviter = Object.assign(createTestUser(), {
      email: "owner@example.com",
      name: "Owner",
    });
    const user = Object.assign(createTestUser(), {
      email: "alice@example.com",
      name: "Alice",
    });
    em.findOne.mockResolvedValueOnce(null).mockResolvedValueOnce(null);
    const invitation =
      await workspaceInvitationService.createWorkspaceInvitation(
        workspace,
        inviter,
        {
          email: "alice@example.com",
          roles: ["member"],
        },
      );
    expect(invitation.status).toBe("pending");
    expect(invitation.inviter).toBe(inviter);
    expect(invitation.expiresAt).toBeInstanceOf(Date);
    em.findOne.mockResolvedValueOnce(invitation).mockResolvedValueOnce(null);
    await expect(
      workspaceInvitationService.acceptWorkspaceInvitation(user, invitation.id),
    ).resolves.toEqual({
      invitation,
      member: expect.objectContaining({
        roles: ["member"],
        status: "ACTIVE",
        user,
      }),
    });
    expect(invitation.status).toBe("accepted");
  });
  it.each(["different@example.com", null])(
    "checks login identity when the member contact email is %s",
    async (contactEmail) => {
      const { em, workspaceInvitationService } = createWorkspaceServices();
      const workspace = createTestWorkspace();
      const inviter = Object.assign(createTestUser(), {
        email: "owner@example.com",
      });
      const user = Object.assign(createTestUser(), {
        email: "alice@example.com",
      });
      const member = Object.assign(createTestWorkspaceMember(), {
        user,
        workspace,
        email: contactEmail,
      });
      em.findOne.mockImplementation((entity, where) => {
        if (entity === User) {
          return Promise.resolve(user);
        }
        if (
          entity === WorkspaceMember &&
          "user" in where &&
          where.user === user.id
        ) {
          return Promise.resolve(member);
        }
        return Promise.resolve(null);
      });
      await expect(
        workspaceInvitationService.createWorkspaceInvitation(
          workspace,
          inviter,
          {
            email: " ALICE@example.com ",
          },
        ),
      ).rejects.toThrow("User is already a member");
      expect(em.findOne).toHaveBeenNthCalledWith(
        1,
        User,
        { email: user.email },
        { fields: ["id"], filters: false },
      );
      expect(em.findOne).toHaveBeenCalledWith(
        WorkspaceMember,
        {
          workspace,
          user: user.id,
        },
        { filters: false },
      );
      expect(em.create).not.toHaveBeenCalled();
    },
  );
  it.each([false, true])(
    "allows an invited email used only as another member's contact address (registered: %s)",
    async (registered) => {
      const { em, workspaceInvitationService } = createWorkspaceServices();
      const workspace = createTestWorkspace();
      const inviter = createTestUser();
      const email = "invitee@example.com";
      const user = Object.assign(createTestUser(), { email });
      const unrelatedWorkspaceMember = Object.assign(
        createTestWorkspaceMember(),
        {
          email,
          workspace,
          user: createTestUser(),
        },
      );
      em.findOne.mockImplementation((entity, where) => {
        if (entity === User) {
          return Promise.resolve(registered ? user : null);
        }
        if (
          entity === WorkspaceMember &&
          "email" in where &&
          where.email === email
        ) {
          return Promise.resolve(unrelatedWorkspaceMember);
        }
        return Promise.resolve(null);
      });
      await expect(
        workspaceInvitationService.createWorkspaceInvitation(
          workspace,
          inviter,
          { email },
        ),
      ).resolves.toMatchObject({ email, status: "pending" });
      expect(em.findOne).toHaveBeenCalledWith(
        User,
        { email },
        { fields: ["id"], filters: false },
      );
      expect(em.create).toHaveBeenCalledTimes(1);
      expect(em.create).toHaveBeenCalledWith(
        WorkspaceInvitation,
        expect.objectContaining({ email }),
      );
      if (registered) {
        expect(em.findOne).toHaveBeenCalledWith(
          WorkspaceMember,
          { workspace, user: user.id },
          { filters: false },
        );
      } else {
        expect(
          em.findOne.mock.calls.some(([entity]) => entity === WorkspaceMember),
        ).toBe(false);
      }
    },
  );
  it("rejects duplicate active invitations and unauthenticated email senders", async () => {
    const workspace = createTestWorkspace();
    const inviter = Object.assign(createTestUser(), {
      email: "owner@example.com",
    });
    const activeWorkspaceInvitation = Object.assign(
      createTestWorkspaceInvitation(),
      {
        email: "alice@example.com",
        expiresAt: new Date(Date.now() + 60000),
        status: "pending" as const,
        workspace,
      },
    );
    const duplicate = createWorkspaceServices();
    duplicate.em.findOne
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(activeWorkspaceInvitation);
    await expect(
      duplicate.workspaceInvitationService.createWorkspaceInvitation(
        workspace,
        inviter,
        {
          email: activeWorkspaceInvitation.email,
        },
      ),
    ).rejects.toThrow("User is already invited to this workspace");
    const missingSender = createWorkspaceServices({
      sendWorkspaceInvitationEmail: vi.fn().mockResolvedValue(undefined),
    });
    missingSender.em.findOne.mockResolvedValue(null);
    await expect(
      missingSender.workspaceInvitationService.createWorkspaceInvitation(
        workspace,
        inviter,
        {
          email: "bob@example.com",
        },
      ),
    ).rejects.toThrow(
      "WorkspaceInvitation sender is not an active workspace member",
    );
  });
  it("maps invitation uniqueness races to a conflict response", async () => {
    const { em, workspaceInvitationService } = createWorkspaceServices();
    em.transactional.mockRejectedValue(
      new UniqueConstraintViolationException(new Error("duplicate")),
    );
    await expect(
      workspaceInvitationService.createWorkspaceInvitation(
        createTestWorkspace(),
        createTestUser(),
        {
          email: "alice@example.com",
        },
      ),
    ).rejects.toThrow("User is already invited to this workspace");
  });
  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY, 1.5])(
    "rejects invalid invitation lifetime %s at the service boundary",
    async (expiresIn) => {
      const { em, workspaceInvitationService } = createWorkspaceServices();
      await expect(
        workspaceInvitationService.createWorkspaceInvitation(
          createTestWorkspace(),
          createTestUser(),
          {
            email: "alice@example.com",
            expiresIn,
          },
        ),
      ).rejects.toThrow(
        "Workspace invitation lifetime must be a positive integer",
      );
      expect(em.findOne).not.toHaveBeenCalled();
      expect(em.persist).not.toHaveBeenCalled();
    },
  );
  it("sends the configured invitation email after persisting the invitation", async () => {
    const sendWorkspaceInvitationEmail = vi.fn().mockResolvedValue(undefined);
    const { em, workspaceInvitationService } = createWorkspaceServices({
      sendWorkspaceInvitationEmail,
    });
    const workspace = createTestWorkspace();
    const inviter = Object.assign(createTestUser(), {
      email: "owner@example.com",
      name: "Owner",
    });
    const inviterWorkspaceMember = Object.assign(createTestWorkspaceMember(), {
      roles: ["owner"],
      user: inviter,
      workspace,
    });
    const request = new Request("https://app.example.com/invitations");
    em.findOne
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(inviterWorkspaceMember);
    const invitation =
      await workspaceInvitationService.createWorkspaceInvitation(
        workspace,
        inviter,
        {
          email: " INVITED@example.com ",
          roles: ["admin"],
        },
        request,
      );
    expect(sendWorkspaceInvitationEmail).toHaveBeenCalledWith(
      {
        email: "invited@example.com",
        id: invitation.id,
        invitation,
        inviter: expect.objectContaining({
          id: inviterWorkspaceMember.id,
          roles: ["owner"],
          user: inviter,
        }),
        roles: ["admin"],
        workspace,
      },
      request,
    );
    expect(em.flush.mock.invocationCallOrder[0]).toBeLessThan(
      sendWorkspaceInvitationEmail.mock.invocationCallOrder[0],
    );
  });
  it("cancels a pending invitation when email delivery fails", async () => {
    const deliveryError = new Error("SMTP unavailable");
    const sendWorkspaceInvitationEmail = vi
      .fn()
      .mockRejectedValue(deliveryError);
    const { em, workspaceInvitationService } = createWorkspaceServices({
      sendWorkspaceInvitationEmail,
    });
    const workspace = createTestWorkspace();
    const inviter = Object.assign(createTestUser(), {
      email: "owner@example.com",
      name: "Owner",
    });
    const inviterWorkspaceMember = Object.assign(createTestWorkspaceMember(), {
      roles: ["owner"],
      user: inviter,
      workspace,
    });
    em.findOne
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(inviterWorkspaceMember);
    await expect(
      workspaceInvitationService.createWorkspaceInvitation(workspace, inviter, {
        email: "invited@example.com",
      }),
    ).rejects.toBe(deliveryError);
    const invitation = em.create.mock.results.at(-1)
      ?.value as WorkspaceInvitation;
    expect(em.nativeUpdate).toHaveBeenCalledWith(
      WorkspaceInvitation,
      { id: invitation.id, status: "pending" },
      { status: "canceled" },
    );
  });
  it("ignores expired pending invitations when creating a replacement", async () => {
    const { em, workspaceInvitationService } = createWorkspaceServices();
    const workspace = createTestWorkspace();
    const inviter = Object.assign(createTestUser(), {
      email: "owner@example.com",
      name: "Owner",
    });
    const expired = Object.assign(createTestWorkspaceInvitation(), {
      email: "alice@example.com",
      expiresAt: new Date(Date.now() - 60000),
      status: "pending" as const,
      workspace,
    });
    em.findOne.mockResolvedValueOnce(null).mockResolvedValueOnce(expired);
    await expect(
      workspaceInvitationService.createWorkspaceInvitation(workspace, inviter, {
        email: "alice@example.com",
      }),
    ).resolves.toBeInstanceOf(WorkspaceInvitation);
    expect(em.findOne).toHaveBeenNthCalledWith(
      2,
      WorkspaceInvitation,
      {
        email: "alice@example.com",
        status: "pending",
        workspace,
      },
      { filters: false },
    );
    expect(expired.status).toBe("canceled");
    expect(em.flush).toHaveBeenCalledTimes(2);
  });
  it("cancels a pending invitation while retaining its lifecycle record", async () => {
    const { em, workspaceInvitationService } = createWorkspaceServices();
    const invitation = Object.assign(createTestWorkspaceInvitation(), {
      status: "pending" as const,
    });
    await expect(
      workspaceInvitationService.cancelWorkspaceInvitation(invitation),
    ).resolves.toBe(invitation);
    expect(invitation.status).toBe("canceled");
    expect(em.remove).not.toHaveBeenCalled();
    expect(em.nativeUpdate).toHaveBeenCalledWith(
      WorkspaceInvitation,
      expect.objectContaining({
        id: invitation.id,
        status: "pending",
      }),
      { status: "canceled" },
    );
  });
  it("rejects a concurrent invitation cancellation", async () => {
    const { em, workspaceInvitationService } = createWorkspaceServices();
    const invitation = Object.assign(createTestWorkspaceInvitation(), {
      status: "pending" as const,
    });
    em.nativeUpdate.mockResolvedValueOnce(0);
    await expect(
      workspaceInvitationService.cancelWorkspaceInvitation(invitation),
    ).rejects.toThrow("Workspace invitation is not pending");
    expect(invitation.status).toBe("pending");
  });
  it.each(["entity", "id", "missing"] as const)(
    "rejects an invitation supplied as %s without deleting its audit record",
    async (input) => {
      const { em, workspaceInvitationService } = createWorkspaceServices();
      const user = Object.assign(createTestUser(), {
        email: "ALICE@example.com",
      });
      const invitation = Object.assign(createTestWorkspaceInvitation(), {
        email: "alice@example.com",
        status: "pending" as const,
      });
      em.findOne.mockResolvedValue(input === "missing" ? null : invitation);
      const result = workspaceInvitationService.rejectWorkspaceInvitation(
        user,
        input === "entity" ? invitation : invitation.id,
      );
      if (input === "missing") {
        await expect(result).rejects.toThrow("Workspace invitation not found");
      } else {
        await expect(result).resolves.toBe(invitation);
      }
      if (input !== "entity") {
        expect(em.findOne).toHaveBeenCalledExactlyOnceWith(
          WorkspaceInvitation,
          { id: invitation.id },
          { populate: ["workspace"], refresh: true },
        );
      }
      if (input === "missing") {
        expect(em.nativeUpdate).not.toHaveBeenCalled();
        expect(em.remove).not.toHaveBeenCalled();
        return;
      }
      expect(invitation.status).toBe("rejected");
      expect(em.remove).not.toHaveBeenCalled();
      expect(em.nativeUpdate).toHaveBeenCalledWith(
        WorkspaceInvitation,
        {
          email: "alice@example.com",
          id: invitation.id,
          status: "pending",
        },
        { status: "rejected" },
      );
    },
  );
  it("rejects a concurrent invitation rejection", async () => {
    const { em, workspaceInvitationService } = createWorkspaceServices();
    const user = Object.assign(createTestUser(), {
      email: "alice@example.com",
    });
    const invitation = Object.assign(createTestWorkspaceInvitation(), {
      email: user.email,
      status: "pending" as const,
    });
    em.nativeUpdate.mockResolvedValueOnce(0);
    await expect(
      workspaceInvitationService.rejectWorkspaceInvitation(user, invitation),
    ).rejects.toThrow("Workspace invitation is not pending");
    expect(invitation.status).toBe("pending");
  });
  it("does not accept expired or already completed invitations", async () => {
    const { em, workspaceInvitationService } = createWorkspaceServices();
    const user = Object.assign(createTestUser(), {
      email: "alice@example.com",
    });
    const expired = Object.assign(createTestWorkspaceInvitation(), {
      email: user.email,
      expiresAt: new Date(Date.now() - 1),
      status: "pending" as const,
    });
    em.findOne.mockResolvedValueOnce(expired);
    await expect(
      workspaceInvitationService.acceptWorkspaceInvitation(user, expired.id),
    ).rejects.toThrow("Workspace invitation has expired");
    expect(expired.status).toBe("pending");
    expect(em.persist).not.toHaveBeenCalled();
    const accepted = Object.assign(createTestWorkspaceInvitation(), {
      email: user.email,
      expiresAt: new Date(Date.now() + 60000),
      status: "accepted" as const,
    });
    em.findOne.mockResolvedValueOnce(accepted);
    await expect(
      workspaceInvitationService.acceptWorkspaceInvitation(user, accepted.id),
    ).rejects.toThrow("Workspace invitation is not pending");
    expect(em.persist).not.toHaveBeenCalled();
  });
  it("does not accept invitations for a deleted workspace", async () => {
    const { em, workspaceInvitationService } = createWorkspaceServices();
    const user = Object.assign(createTestUser(), {
      email: "alice@example.com",
    });
    const workspace = createTestWorkspace();
    em.refreshOrFail.mockRejectedValue(
      new NotFoundException("Workspace not found"),
    );
    const invitation = Object.assign(createTestWorkspaceInvitation(), {
      email: user.email,
      expiresAt: new Date(Date.now() + 60000),
      status: "pending" as const,
      workspace,
    });
    em.findOne.mockResolvedValueOnce(invitation);
    await expect(
      workspaceInvitationService.acceptWorkspaceInvitation(user, invitation.id),
    ).rejects.toThrow("Workspace not found");
    expect(em.persist).not.toHaveBeenCalled();
  });
  it("rejects missing, mismatched, and already-member invitation acceptance", async () => {
    const { em, workspaceInvitationService } = createWorkspaceServices();
    const user = Object.assign(createTestUser(), {
      email: "alice@example.com",
    });
    em.findOne.mockResolvedValueOnce(null);
    await expect(
      workspaceInvitationService.acceptWorkspaceInvitation(user, "missing"),
    ).resolves.toBeNull();
    const invitation = Object.assign(createTestWorkspaceInvitation(), {
      email: "other@example.com",
      expiresAt: new Date(Date.now() + 60000),
      status: "pending" as const,
      workspace: createTestWorkspace(),
    });
    em.findOne.mockResolvedValueOnce(invitation);
    await expect(
      workspaceInvitationService.acceptWorkspaceInvitation(user, invitation.id),
    ).rejects.toThrow("Workspace invitation belongs to another email address");
    invitation.email = user.email;
    em.findOne
      .mockResolvedValueOnce(invitation)
      .mockResolvedValueOnce(createTestWorkspaceMember());
    await expect(
      workspaceInvitationService.acceptWorkspaceInvitation(user, invitation.id),
    ).rejects.toThrow("User is already a member");
  });
});

describe("recipient authorization", () => {
  it.each(["pending", "accepted", "canceled", "rejected"] as const)(
    "does not reveal a foreign invitation's %s status",
    async (status) => {
      const { em, workspaceInvitationService } = createWorkspaceServices();
      const user = Object.assign(createTestUser(), {
        email: "recipient@example.test",
      });
      const invitation = Object.assign(createTestWorkspaceInvitation(), {
        email: "another@example.test",
        status,
      });
      await expect(
        workspaceInvitationService.rejectWorkspaceInvitation(user, invitation),
      ).rejects.toThrow(
        "Workspace invitation belongs to another email address",
      );
      expect(em.nativeUpdate).not.toHaveBeenCalled();
    },
  );
});

describe("conditional lifecycle authorization", () => {
  describe("conditional service authorization", () => {
    it.each(["accept", "reject"] as const)(
      "checks the loaded invitation recipient before %s",
      async (operation) => {
        await withIdentity(async (fixture) => {
          const { workspaceInvitationService, em, user, workspace } = fixture;
          const invitation = Object.assign(
            persistedEntity(new WorkspaceInvitation()),
            {
              id: "blocked",
              workspace,
              email: "another-recipient@example.com",
              status: "pending",
              expiresAt: new Date(Date.now() + 60000),
              roles: ["member"],
            },
          );
          em.findOne.mockImplementation((Entity: unknown) =>
            Promise.resolve(Entity === WorkspaceInvitation ? invitation : null),
          );
          await expect(
            operation === "accept"
              ? workspaceInvitationService.acceptWorkspaceInvitation(
                  user,
                  invitation.id,
                )
              : workspaceInvitationService.rejectWorkspaceInvitation(
                  user,
                  invitation.id,
                ),
          ).rejects.toThrow(ForbiddenException);
          expect(invitation.status).toBe("pending");
          expect(em.persist).not.toHaveBeenCalled();
          expect(em.nativeUpdate).not.toHaveBeenCalled();
        });
      },
    );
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
      ).filter((_row, index) => index === 3),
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
});
