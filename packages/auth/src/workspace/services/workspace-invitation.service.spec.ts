import { ref } from "@mikro-orm/core";
import { ConnectionManager } from "@nest-boot/graphql-connection";
import { RequestContext } from "@nest-boot/request-context";
import { ForbiddenException } from "@nestjs/common";

import { withIdentity } from "../../../test/fixtures/conditional-authorization.fixture.js";
import { persistedEntity } from "../../../test/fixtures/persisted-entity.fixture.js";
import { restoreAuthorization } from "../../../test/mock-authorization.js";
import { mockRlsContext } from "../../../test/mock-rls-context.js";
import {
  createTestUser,
  createTestWorkspace,
  createTestWorkspaceInvitation,
  createTestWorkspaceMember,
  createWorkspaceServices,
} from "../../../test/workspace-service.fixture.js";
import type { ApiKeyObject } from "../../api-key/dtos/api-key.object.js";
import { WorkspaceApiKey } from "../../api-key/dtos/workspace-api-key.object.js";
import { ApiKey } from "../../api-key/entities/api-key.entity.js";
import { AuthAbility } from "../../common/auth.ability.js";
import { omitCredentials } from "../../common/utils/omit-credentials.util.js";
import { SELECTED_WORKSPACE } from "../../core/constants/auth.constants.js";
import { Session } from "../../core/entities/session.entity.js";
import { User } from "../../core/entities/user.entity.js";
import { WorkspaceInvitationConnection } from "../dtos/workspace-invitation.connection.js";
import { Workspace } from "../entities/workspace.entity.js";
import { WorkspaceInvitation } from "../entities/workspace-invitation.entity.js";
import { WorkspaceMember } from "../entities/workspace-member.entity.js";
import { WorkspaceInvitationService } from "./workspace-invitation.service.js";

describe("WorkspaceInvitationService", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    "assertCurrentWorkspace",
    "assertCurrentUser",
    "authorize",
  ] as const)(
    "authorizes the isolated login lookup with %s before reading users",
    async (assertion) => {
      const { workspaceInvitationService, em, authorization } =
        createWorkspaceServices();
      (authorization[assertion] as import("vitest").Mock).mockImplementation(
        () => {
          throw new ForbiddenException();
        },
      );
      await expect(
        workspaceInvitationService.getUserIdForWorkspaceInvitation(
          createTestWorkspace(),
          createTestUser(),
          "private@example.com",
        ),
      ).rejects.toThrow(ForbiddenException);
      expect(em.findOne).not.toHaveBeenCalled();
    },
  );
  it("denies invitation relations when both recipient and workspace access are missing", async () => {
    const { workspaceInvitationService, em, authorization } =
      createWorkspaceServices();
    const user = Object.assign(createTestUser(), {
      email: "recipient@example.com",
    });
    const invitation = Object.assign(createTestWorkspaceInvitation(), {
      email: "another-recipient@example.com",
    });
    vi.mocked(authorization.can).mockReturnValue(false);
    vi.mocked(authorization.assertCurrentWorkspace).mockImplementation(() => {
      throw new ForbiddenException();
    });
    await RequestContext.run(
      async () => {
        RequestContext.set(User, user);
        await expect(
          workspaceInvitationService.getWorkspaceInvitationWorkspace(
            invitation,
          ),
        ).rejects.toThrow(ForbiddenException);
      },
      { type: "test" },
    );
    expect(em.findOne).not.toHaveBeenCalled();
  });
  it.each([
    "getWorkspaceInvitationInviter",
    "getWorkspaceInvitationWorkspace",
  ] as const)("%s rejects related rows hidden by RLS", async (method) => {
    const { workspaceInvitationService, em } = createWorkspaceServices();
    const invitation = Object.assign(createTestWorkspaceInvitation(), {
      email: "invitee@example.com",
      inviter: { id: "inviter" },
    });
    em.findOne.mockResolvedValueOnce(invitation).mockResolvedValueOnce(null);
    await expect(
      workspaceInvitationService[method](invitation),
    ).rejects.toThrow("not found");
    expect(em.findOne).toHaveBeenCalledTimes(2);
  });
  it("resolves invitation relations for recipients with global user-read permission without requiring workspace membership", async () => {
    const { workspaceInvitationService, em, authorization } =
      createWorkspaceServices();
    const session = mockRlsContext(em);
    const recipient = Object.assign(createTestUser(), {
      email: "Invitee@example.com",
    });
    const inviter = Object.assign(createTestUser(), { id: "inviter" });
    const workspace = createTestWorkspace();
    const invitation = Object.assign(createTestWorkspaceInvitation(), {
      email: "invitee@example.com",
      inviter: { id: inviter.id, loadOrFail: vi.fn() },
    });
    em.findOne
      .mockResolvedValueOnce(invitation)
      .mockResolvedValueOnce(inviter)
      .mockResolvedValueOnce(invitation)
      .mockResolvedValueOnce(workspace);
    await RequestContext.run(
      async () => {
        RequestContext.set(User, recipient);
        await expect(
          workspaceInvitationService.getWorkspaceInvitationInviter(invitation),
        ).resolves.toBe(inviter);
        await expect(
          workspaceInvitationService.getWorkspaceInvitationWorkspace(
            invitation,
          ),
        ).resolves.toBe(workspace);
      },
      { type: "test" },
    );
    expect(authorization.can).not.toHaveBeenCalled();
    expect(authorization.assertCurrentWorkspace).not.toHaveBeenCalled();
    expect(authorization.authorize).not.toHaveBeenCalledWith(
      "read",
      WorkspaceInvitation,
    );
    expect(em.findOne).toHaveBeenCalledWith(
      Workspace,
      { id: workspace.id },
      { refresh: true },
    );
    expect(invitation.inviter.loadOrFail).not.toHaveBeenCalled();
    expect(em.fork).not.toHaveBeenCalled();
    expect(em.getSessionContext()).toEqual(session);
  });
  it("does not expose a private inviter merely because an invitation is readable", async () => {
    const { workspaceInvitationService, em, authorization } =
      createWorkspaceServices();
    const recipient = Object.assign(createTestUser(), {
      id: "recipient",
      email: "invitee@example.com",
    });
    const invitation = Object.assign(createTestWorkspaceInvitation(), {
      email: recipient.email,
      inviter: { id: "private-inviter" },
    });
    em.findOne.mockResolvedValue(invitation);
    vi.mocked(authorization.authorize).mockImplementation(
      (_action, subject) => {
        if (subject === User) {
          throw new ForbiddenException();
        }
      },
    );
    await RequestContext.run(
      async () => {
        RequestContext.set(User, recipient);
        await expect(
          workspaceInvitationService.getWorkspaceInvitationInviter(invitation),
        ).rejects.toThrow(ForbiddenException);
      },
      { type: "test" },
    );
    expect(em.findOne).toHaveBeenCalledTimes(1);
    expect(em.findOne).toHaveBeenCalledWith(
      WorkspaceInvitation,
      { id: invitation.id },
      { refresh: true },
    );
  });
  it("requires workspace authorization for invitation relations of non-recipients", async () => {
    const { workspaceInvitationService, em, authorization } =
      createWorkspaceServices();
    const invitation = Object.assign(createTestWorkspaceInvitation(), {
      email: "other@example.com",
    });
    const workspace = createTestWorkspace();
    em.findOne
      .mockResolvedValueOnce(invitation)
      .mockResolvedValueOnce(workspace);
    await expect(
      workspaceInvitationService.getWorkspaceInvitationWorkspace(invitation),
    ).resolves.toBe(workspace);
    expect(authorization.assertCurrentWorkspace).toHaveBeenCalledWith(
      invitation.workspace,
    );
    expect(authorization.authorize).toHaveBeenCalledWith("read", invitation);
    vi.mocked(authorization.assertCurrentWorkspace).mockImplementation(() => {
      throw new ForbiddenException();
    });
    em.findOne.mockClear();
    await expect(
      workspaceInvitationService.getWorkspaceInvitationInviter(invitation),
    ).rejects.toThrow(ForbiddenException);
    expect(em.findOne).not.toHaveBeenCalled();
  });
  it("does not resolve cached invitation relations when the parent is hidden by RLS", async () => {
    const { workspaceInvitationService, em } = createWorkspaceServices();
    const invitation = Object.assign(createTestWorkspaceInvitation(), {
      email: "invitee@example.com",
    });
    em.findOne.mockResolvedValue(null);
    await expect(
      workspaceInvitationService.getWorkspaceInvitationInviter(invitation),
    ).rejects.toThrow("Workspace invitation not found");
    expect(em.findOne).toHaveBeenCalledTimes(1);
    expect(em.findOne).toHaveBeenCalledWith(
      WorkspaceInvitation,
      { id: invitation.id },
      { refresh: true },
    );
  });
  it("reads one invitation with the request manager without bypassing RLS or filters", async () => {
    const { workspaceInvitationService, em, authorization } =
      createWorkspaceServices();
    const session = mockRlsContext(em);
    const invitation = Object.assign(createTestWorkspaceInvitation(), {
      email: "recipient@example.com",
    });
    em.findOne.mockResolvedValueOnce(invitation).mockResolvedValueOnce(null);
    await expect(
      workspaceInvitationService.getWorkspaceInvitation(invitation.id),
    ).resolves.toBe(invitation);
    await expect(
      workspaceInvitationService.getWorkspaceInvitation("hidden"),
    ).resolves.toBeNull();
    expect(em.findOne).toHaveBeenCalledWith(
      WorkspaceInvitation,
      { id: invitation.id },
      { refresh: true },
    );
    expect(authorization.can).toHaveBeenCalledWith("read", WorkspaceInvitation);
    expect(em.fork).not.toHaveBeenCalled();
    expect(em.getSessionContext()).toEqual(session);
    vi.mocked(authorization.can).mockReturnValue(false);
    vi.mocked(authorization.can).mockReturnValue(false);
    await expect(
      workspaceInvitationService.getWorkspaceInvitation(invitation.id),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(em.findOne).toHaveBeenCalledTimes(2);
  });
  it("requires a user session for recipient operations before querying", async () => {
    const { workspaceInvitationService, authorization, em } =
      createWorkspaceServices();
    const user = createTestUser();
    const invitation = createTestWorkspaceInvitation();
    vi.mocked(authorization.assertUserSession).mockImplementation(() => {
      throw new ForbiddenException();
    });
    for (const operation of [
      () => workspaceInvitationService.getWorkspaceInvitationByUser("id", user),
      () =>
        workspaceInvitationService.getWorkspaceInvitationConnectionByUser(
          user,
          { first: 20 },
        ),
      () => workspaceInvitationService.acceptWorkspaceInvitation(user, "id"),
      () =>
        workspaceInvitationService.rejectWorkspaceInvitation(user, invitation),
    ]) {
      await expect(operation()).rejects.toBeInstanceOf(ForbiddenException);
    }
    expect(authorization.assertUserSession).toHaveBeenCalledWith(user);
    expect(authorization.assertUserSession).toHaveBeenCalledTimes(4);
    expect(em.find).not.toHaveBeenCalled();
    expect(em.findOne).not.toHaveBeenCalled();
    expect(em.nativeUpdate).not.toHaveBeenCalled();
  });
  it("gets and lists workspace and current-user invitations", async () => {
    const { em, workspaceInvitationService } = createWorkspaceServices();
    const workspace = createTestWorkspace();
    const user = Object.assign(createTestUser(), {
      email: "ALICE@example.com",
    });
    const invitation = Object.assign(createTestWorkspaceInvitation(), {
      email: "alice@example.com",
    });
    em.findOne.mockResolvedValue(invitation);
    const connection = { edges: [{ node: invitation }], pageInfo: {} };
    const find = vi
      .spyOn(ConnectionManager.prototype, "find")
      .mockResolvedValue(connection as never);
    const args = { first: 20, after: "cursor" };
    await expect(
      workspaceInvitationService.getWorkspaceInvitationByUser(
        invitation.id,
        user,
      ),
    ).resolves.toBe(invitation);
    await expect(
      workspaceInvitationService.getWorkspaceInvitationByWorkspace(
        invitation.id,
        workspace,
      ),
    ).resolves.toBe(invitation);
    await expect(
      workspaceInvitationService.getWorkspaceInvitationConnectionByWorkspace(
        workspace,
        args,
      ),
    ).resolves.toBe(connection);
    await expect(
      workspaceInvitationService.getWorkspaceInvitationConnectionByUser(
        user,
        args,
      ),
    ).resolves.toBe(connection);
    expect(em.findOne).toHaveBeenCalledWith(WorkspaceInvitation, {
      email: "alice@example.com",
      id: invitation.id,
    });
    expect(em.findOne).toHaveBeenCalledWith(WorkspaceInvitation, {
      id: invitation.id,
      workspace,
    });
    expect(find).toHaveBeenNthCalledWith(
      1,
      WorkspaceInvitationConnection,
      args,
      {
        where: { workspace },
      },
    );
    expect(find).toHaveBeenNthCalledWith(
      2,
      WorkspaceInvitationConnection,
      args,
      {
        where: {
          email: "alice@example.com",
          expiresAt: { $gt: expect.any(Date) },
          status: "pending",
        },
      },
    );
    find.mockRestore();
  });
});

describe("read authorization", () => {
  describe("WorkspaceInvitationService read authorization", () => {
    const options = {};
    it.each([
      {
        name: "recipient without a workspace",
        recipient: true,
        selected: "",
        member: false,
        canRead: false,
        allowed: true,
      },
      {
        name: "recipient in another workspace",
        recipient: true,
        selected: "other",
        member: true,
        canRead: false,
        allowed: true,
      },
      {
        name: "unrelated user without a workspace",
        recipient: false,
        selected: "",
        member: false,
        canRead: false,
        allowed: false,
      },
      {
        name: "reader in another workspace",
        recipient: false,
        selected: "other",
        member: true,
        canRead: true,
        allowed: false,
      },
      {
        name: "non-member in the selected workspace",
        recipient: false,
        selected: "workspace-1",
        member: false,
        canRead: true,
        allowed: false,
      },
      {
        name: "member without invitation read permission",
        recipient: false,
        selected: "workspace-1",
        member: true,
        canRead: false,
        allowed: false,
      },
      {
        name: "authorized workspace reader",
        recipient: false,
        selected: "workspace-1",
        member: true,
        canRead: true,
        allowed: true,
      },
    ])(
      "checks $name even when the database returns the row",
      async (scenario) => {
        const { em } = createWorkspaceServices();
        restoreAuthorization();
        const service = new WorkspaceInvitationService(em, options);
        const workspace = createTestWorkspace();
        const invitation = Object.assign(createTestWorkspaceInvitation(), {
          email: "recipient@example.com",
          workspace: ref(Workspace, workspace),
        });
        em.findOne.mockResolvedValue(invitation);
        await RequestContext.run(
          async () => {
            RequestContext.set(
              User,
              Object.assign(createTestUser(), {
                email: scenario.recipient
                  ? "Recipient@example.com"
                  : "other@example.com",
              }),
            );
            RequestContext.set(
              AuthAbility,
              new AuthAbility([
                { action: "read", subject: WorkspaceInvitation },
              ]),
            );
            if (scenario.selected) {
              const selected = Object.assign(createTestWorkspace(), {
                id: scenario.selected,
              });
              RequestContext.set(SELECTED_WORKSPACE, selected);
              if (scenario.member) {
                RequestContext.set(
                  WorkspaceMember,
                  Object.assign(createTestWorkspaceMember(), {
                    workspace: ref(Workspace, selected),
                  }),
                );
              }
            }
            RequestContext.set(
              AuthAbility,
              new AuthAbility(
                scenario.canRead && scenario.member
                  ? [{ action: "read", subject: WorkspaceInvitation }]
                  : [],
              ),
            );
            if (scenario.allowed) {
              await expect(
                service.getWorkspaceInvitation(invitation.id),
              ).resolves.toBe(invitation);
            } else {
              await expect(
                service.getWorkspaceInvitation(invitation.id),
              ).rejects.toThrow(ForbiddenException);
            }
          },
          { type: "test" },
        );
      },
    );
    it.each([
      {
        name: "member API key",
        key: true,
        recipient: false,
        selected: "workspace-1",
        userRead: "none",
        workspaceRead: "allow",
        allowed: true,
      },
      {
        name: "API key in another workspace",
        key: true,
        recipient: false,
        selected: "other",
        userRead: "none",
        workspaceRead: "allow",
        allowed: false,
      },
      {
        name: "API key without read permission",
        key: true,
        recipient: false,
        selected: "workspace-1",
        userRead: "none",
        workspaceRead: "none",
        allowed: false,
      },
      {
        name: "API key with unmatched read conditions",
        key: true,
        recipient: false,
        selected: "workspace-1",
        userRead: "none",
        workspaceRead: "conditional",
        allowed: false,
      },
      {
        name: "member with only workspace read permission",
        key: false,
        recipient: false,
        selected: "workspace-1",
        userRead: "none",
        workspaceRead: "allow",
        allowed: true,
      },
      {
        name: "recipient with only workspace read permission",
        key: false,
        recipient: true,
        selected: "workspace-1",
        userRead: "none",
        workspaceRead: "allow",
        allowed: true,
      },
      {
        name: "recipient with unmatched user conditions and workspace access",
        key: false,
        recipient: true,
        selected: "workspace-1",
        userRead: "conditional",
        workspaceRead: "allow",
        allowed: true,
      },
      {
        name: "recipient without either read permission",
        key: false,
        recipient: true,
        selected: "workspace-1",
        userRead: "none",
        workspaceRead: "none",
        allowed: true,
      },
    ])("checks $name independently of RLS", async (scenario) => {
      const { em } = createWorkspaceServices();
      restoreAuthorization();
      const service = new WorkspaceInvitationService(em, options);
      const invitation = Object.assign(createTestWorkspaceInvitation(), {
        email: "recipient@example.com",
        workspace: ref(Workspace, createTestWorkspace()),
      });
      em.findOne.mockResolvedValue(invitation);
      await RequestContext.run(
        async () => {
          const workspace = Object.assign(createTestWorkspace(), {
            id: scenario.selected,
          });
          RequestContext.set(SELECTED_WORKSPACE, workspace);
          if (scenario.key) {
            RequestContext.set<ApiKeyObject | null>(
              ApiKey,
              Object.assign(
                new WorkspaceApiKey(persistedEntity(new ApiKey())),
                {
                  user: null,
                  workspace: ref(Workspace, workspace),
                },
              ),
            );
          } else {
            RequestContext.set(
              User,
              Object.assign(createTestUser(), {
                email: scenario.recipient
                  ? invitation.email
                  : "other@example.com",
              }),
            );
            RequestContext.set(
              WorkspaceMember,
              Object.assign(createTestWorkspaceMember(), {
                workspace: ref(Workspace, workspace),
              }),
            );
          }
          RequestContext.set(
            AuthAbility,
            new AuthAbility(
              scenario.userRead === "conditional"
                ? [
                    {
                      action: "read",
                      subject: WorkspaceInvitation,
                      conditions: { email: "different@example.com" },
                    },
                  ]
                : [],
            ),
          );
          RequestContext.set(
            AuthAbility,
            new AuthAbility(
              scenario.workspaceRead === "none"
                ? []
                : [
                    {
                      action: "read",
                      subject: WorkspaceInvitation,
                      ...(scenario.workspaceRead === "conditional"
                        ? { conditions: { email: "different@example.com" } }
                        : {}),
                    },
                  ],
            ),
          );
          if (scenario.allowed) {
            await expect(
              service.getWorkspaceInvitation(invitation.id),
            ).resolves.toBe(invitation);
            em.findOne.mockResolvedValueOnce(null);
            await expect(
              service.getWorkspaceInvitation("hidden"),
            ).resolves.toBeNull();
          } else {
            await expect(
              service.getWorkspaceInvitation(invitation.id),
            ).rejects.toThrow(ForbiddenException);
          }
          expect(em.findOne.mock.calls).toHaveLength(
            scenario.allowed
              ? 2
              : scenario.workspaceRead === "none" &&
                  scenario.userRead === "none"
                ? 0
                : 1,
          );
          expect(em.fork.mock.calls).toHaveLength(0);
        },
        { type: "test" },
      );
    });
    it("allows the recipient's own invitation without a management ability", async () => {
      const { em } = createWorkspaceServices();
      restoreAuthorization();
      const service = new WorkspaceInvitationService(em, options);
      const invitation = Object.assign(createTestWorkspaceInvitation(), {
        email: "recipient@example.com",
      });
      em.findOne.mockResolvedValue(invitation);
      await RequestContext.run(
        async () => {
          RequestContext.set(
            User,
            Object.assign(createTestUser(), { email: invitation.email }),
          );
          RequestContext.set(
            AuthAbility,
            new AuthAbility([
              {
                action: "read",
                subject: WorkspaceInvitation,
                conditions: { email: "different@example.com" },
              },
            ]),
          );
          await expect(
            service.getWorkspaceInvitation(invitation.id),
          ).resolves.toBe(invitation);
          expect(em.findOne.mock.calls).toHaveLength(1);
        },
        { type: "test" },
      );
    });
  });
});

describe("conditional authorization", () => {
  describe("conditional service authorization", () => {
    it.each(
      (
        [
          "member",
          "user-invitation",
          "workspace-invitation",
          "workspace",
        ] as const
      ).filter((_row, index) => index === 1 || index === 2),
    )(
      "enforces the ownership or ability boundary for a single %s read",
      async (kind) => {
        await withIdentity(
          async ({
            workspaceMemberService,
            workspaceInvitationService,
            workspaceService,
            em,
            user,
            workspace,
          }) => {
            const entity = Object.assign(
              kind === "member"
                ? persistedEntity(new WorkspaceMember())
                : kind === "workspace"
                  ? persistedEntity(new Workspace())
                  : persistedEntity(new WorkspaceInvitation()),
              { id: "blocked", workspace, email: user.email },
            );
            em.findOne.mockResolvedValue(entity);
            const read = () =>
              kind === "member"
                ? workspaceMemberService.getWorkspaceMember(entity.id)
                : kind === "workspace"
                  ? workspaceService.findOne({ id: entity.id })
                  : kind === "user-invitation"
                    ? workspaceInvitationService.getWorkspaceInvitationByUser(
                        entity.id,
                        user,
                      )
                    : workspaceInvitationService.getWorkspaceInvitationByWorkspace(
                        entity.id,
                        workspace,
                      );
            if (kind === "user-invitation") {
              await expect(read()).resolves.toBe(entity);
              expect(em.findOne).toHaveBeenLastCalledWith(WorkspaceInvitation, {
                id: entity.id,
                email: user.email.toLowerCase(),
              });
            } else {
              await expect(read()).rejects.toThrow(ForbiddenException);
            }
            em.findOne.mockResolvedValue(null);
            await expect(read()).resolves.toBeNull();
          },
        );
      },
    );
    it.each(
      (
        [
          "member",
          "user-invitation",
          "workspace-invitation",
          "user",
          "workspace",
          "session",
        ] as const
      ).filter((_row, index) => index === 1 || index === 2),
    )(
      "uses the ownership or instance-ability boundary for %s connections",
      async (kind) => {
        await withIdentity(
          async ({
            workspaceMemberService,
            workspaceInvitationService,
            workspaceService,
            userService,
            sessionService,
            user,
            workspace,
          }) => {
            const Entity =
              kind === "member"
                ? WorkspaceMember
                : kind === "user"
                  ? User
                  : kind === "workspace"
                    ? Workspace
                    : kind === "session"
                      ? Session
                      : WorkspaceInvitation;
            const node = Object.assign(new Entity(), { id: "allowed" });
            const result = {
              edges: [{ node, cursor: "cursor" }],
              pageInfo: { hasNextPage: true },
            };
            vi.spyOn(ConnectionManager.prototype, "find").mockResolvedValue(
              result as never,
            );
            const read = () =>
              kind === "member"
                ? workspaceMemberService.getWorkspaceMemberConnectionByWorkspace(
                    workspace,
                    {
                      first: 1,
                    },
                  )
                : kind === "user"
                  ? userService.getUserConnection({ first: 1 })
                  : kind === "workspace"
                    ? workspaceService.getWorkspaceConnectionByUser(user, {
                        first: 1,
                      })
                    : kind === "session"
                      ? sessionService.getSessionConnectionByUser(
                          Object.assign(persistedEntity(new User()), {
                            id: "other",
                          }),
                          { first: 1 },
                        )
                      : kind === "user-invitation"
                        ? workspaceInvitationService.getWorkspaceInvitationConnectionByUser(
                            user,
                            {
                              first: 1,
                            },
                          )
                        : workspaceInvitationService.getWorkspaceInvitationConnectionByWorkspace(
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
            if (kind === "workspace") {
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
              expect(ConnectionManager.prototype.find).toHaveBeenLastCalledWith(
                expect.anything(),
                { first: 1 },
                expect.objectContaining({
                  where: expect.objectContaining({ id: expect.anything() }),
                }),
              );
            } else if (kind === "user-invitation") {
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
              expect(ConnectionManager.prototype.find).toHaveBeenLastCalledWith(
                expect.anything(),
                { first: 1 },
                expect.objectContaining({
                  where: expect.objectContaining({
                    email: user.email.toLowerCase(),
                    status: "pending",
                  }),
                }),
              );
            } else {
              await expect(read()).rejects.toThrow(ForbiddenException);
            }
            expect(result.edges).toHaveLength(1);
          },
        );
      },
    );
  });
});
