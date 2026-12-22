import { LockMode } from "@mikro-orm/core";
import { ConnectionManager } from "@nest-boot/graphql-connection";
import { RequestContext } from "@nest-boot/request-context";
import { ForbiddenException, NotFoundException } from "@nestjs/common";

import { withIdentity } from "../../../test/fixtures/conditional-authorization.fixture.js";
import {
  createTestUser,
  createTestWorkspace,
  createTestWorkspaceMember,
  createWorkspaceServices,
} from "../../../test/fixtures/workspace-service.fixture.js";
import { mockRlsContext } from "../../../test/mock-rls-context.js";
import { ApiKey } from "../../api-key/entities/api-key.entity.js";
import { UserApiKey } from "../../api-key/entities/user-api-key.entity.js";
import { WorkspaceApiKey } from "../../api-key/entities/workspace-api-key.entity.js";
import type { ApiKeyRecord } from "../../api-key/types/api-key-record.type.js";
import { AuthAbility } from "../../common/auth.ability.js";
import { omitCredentials } from "../../common/utils/omit-credentials.util.js";
import { SELECTED_WORKSPACE } from "../../core/constants/auth.constants.js";
import { Session } from "../../core/entities/session.entity.js";
import { User } from "../../core/entities/user.entity.js";
import { Workspace } from "../entities/workspace.entity.js";
import { WorkspaceMember } from "../entities/workspace-member.entity.js";

describe("WorkspaceService and cross-domain coordination", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(["member", "member-key"] as const)(
    "refreshes workspace-profile-dependent abilities after commit for a %s",
    async (principal) => {
      const { workspaceService, em } = createWorkspaceServices({
        buildAbility: ({ builder: { cannot }, workspace }) => {
          if (!workspace) {
            return;
          }
          if (workspace.name === "Locked") {
            cannot("delete", Workspace);
          }
        },
      });
      const workspace = createTestWorkspace();
      em.findOne.mockImplementation((_entity, _where, options) =>
        Promise.resolve(
          options?.lockMode === LockMode.PESSIMISTIC_WRITE
            ? Object.assign(new Workspace(), workspace)
            : workspace,
        ),
      );
      await RequestContext.run(
        async () => {
          const ability = new AuthAbility([
            { action: "delete", subject: Workspace },
          ]);
          RequestContext.set(SELECTED_WORKSPACE, workspace);
          RequestContext.set(AuthAbility, ability);
          if (principal === "member") {
            const user = createTestUser();
            RequestContext.set(User, user);
            RequestContext.set(
              WorkspaceMember,
              Object.assign(createTestWorkspaceMember(), {
                user,
                workspace,
                roles: ["owner"],
              }),
            );
          } else {
            RequestContext.set<ApiKeyRecord | null>(
              ApiKey,
              Object.assign(new WorkspaceApiKey(), {
                permissions: ["workspace:update", "workspace:delete"],
              }),
            );
          }
          em.flush.mockRejectedValueOnce(new Error("Commit failed"));
          await expect(
            workspaceService.updateWorkspace(workspace.id, { name: "Locked" }),
          ).rejects.toThrow("Commit failed");
          expect.soft(workspace.name).toBe("Acme");
          expect(RequestContext.get(AuthAbility)).toBe(ability);
          em.flush.mockImplementationOnce(() => {
            expect(RequestContext.get(AuthAbility)).toBe(ability);
            return Promise.resolve();
          });
          await workspaceService.updateWorkspace(workspace.id, {
            name: "Locked",
          });
          expect(
            RequestContext.get<Workspace | null>(SELECTED_WORKSPACE)?.name,
          ).toBe("Locked");
          expect(
            RequestContext.get(AuthAbility)?.can("delete", Workspace),
          ).toBe(false);
        },
        { type: "test" },
      );
    },
  );

  it("updates by ID using write authorization without requiring read permission", async () => {
    const { workspaceService, em, authorization } = createWorkspaceServices();
    const workspace = createTestWorkspace();
    em.findOne.mockResolvedValue(workspace);
    vi.mocked(authorization.authorize).mockImplementation((action) => {
      if (action === "read") {
        throw new ForbiddenException();
      }
    });
    await expect(
      workspaceService.updateWorkspace(workspace.id, { name: "Renamed" }),
    ).resolves.toBe(workspace);
    expect(em.findOne).toHaveBeenCalledWith(
      Workspace,
      { id: workspace.id },
      { refresh: true, lockMode: LockMode.PESSIMISTIC_WRITE },
    );
    expect(authorization.authorize).toHaveBeenNthCalledWith(
      1,
      "update",
      Workspace,
    );
    expect(authorization.authorize).toHaveBeenCalledWith("update", workspace);
    expect(authorization.assertCurrentWorkspace).toHaveBeenCalledWith({
      id: workspace.id,
    });
    expect(authorization.authorize).not.toHaveBeenCalledWith(
      "read",
      expect.anything(),
    );
    expect(workspace.name).toBe("Renamed");
    expect(em.flush).toHaveBeenCalledOnce();
  });

  it.each(["type", "instance", "missing"] as const)(
    "does not write when ID-based workspace authorization fails at %s",
    async (failure) => {
      const { workspaceService, em, authorization } = createWorkspaceServices();
      const workspace = createTestWorkspace();
      em.findOne.mockResolvedValue(failure === "missing" ? null : workspace);
      authorization.authorize.mockImplementation((_action, subject) => {
        if (
          (failure === "type" && subject === Workspace) ||
          (failure === "instance" && subject === workspace)
        ) {
          throw new ForbiddenException();
        }
      });
      await expect(
        workspaceService.updateWorkspace(workspace.id, { name: "Denied" }),
      ).rejects.toThrow(
        failure === "missing"
          ? "Workspace not found"
          : /forbidden|not allowed/i,
      );
      expect(em.findOne).toHaveBeenCalledTimes(failure === "type" ? 0 : 1);
      if (failure === "missing") {
        // The selected row can disappear before the transaction obtains its lock.
        await expect(
          workspaceService.updateWorkspace(workspace, { name: "Denied" }),
        ).rejects.toBeInstanceOf(NotFoundException);
      }
      expect(workspace.name).toBe("Acme");
      expect(em.assign).not.toHaveBeenCalled();
      expect(em.flush).not.toHaveBeenCalled();
    },
  );

  it("fails before persistence when a service-level permission is denied", async () => {
    const { authorization, em, workspaceService } = createWorkspaceServices();
    vi.mocked(authorization.authorize).mockImplementation(() => {
      throw new ForbiddenException();
    });
    await expect(
      workspaceService.updateWorkspace(createTestWorkspace(), {
        name: "Denied",
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      workspaceService.slugExists("acme", createTestUser()),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(em.assign).not.toHaveBeenCalled();
    expect(em.flush).not.toHaveBeenCalled();
    expect(em.findOne).not.toHaveBeenCalled();
  });

  it.each(["assertCurrentUser", "authorize"] as const)(
    "checks %s before starting unrestricted workspace creation",
    async (check) => {
      const { authorization, em, workspaceService } = createWorkspaceServices();
      (authorization[check] as import("vitest").Mock).mockImplementation(() => {
        throw new ForbiddenException();
      });
      await expect(
        workspaceService.createWorkspace(createTestUser(), {
          name: "Denied",
          slug: "denied",
        }),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(em.fork).not.toHaveBeenCalled();
      expect(em.transactional).not.toHaveBeenCalled();
      expect(em.create).not.toHaveBeenCalled();
      expect(em.persist).not.toHaveBeenCalled();
    },
  );

  it("uses delete ability independently of the configured creator role", async () => {
    const { workspaceService, authorization, em } = createWorkspaceServices({
      creatorRole: "founder",
      defaultRole: "viewer",
      permissions: [],
      roles: { founder: [], viewer: [] },
    });
    const workspace = createTestWorkspace();
    em.findOne.mockResolvedValue(workspace);
    await expect(workspaceService.deleteWorkspace(workspace)).resolves.toBe(
      workspace,
    );
    expect(authorization.authorize).toHaveBeenCalledWith("delete", workspace);
  });

  it("rejects workspace deletion without delete ability", async () => {
    const { em, workspaceService, authorization } = createWorkspaceServices();
    const workspace = createTestWorkspace();
    vi.mocked(authorization.authorize).mockImplementation(() => {
      throw new ForbiddenException();
    });
    await expect(
      workspaceService.deleteWorkspace(workspace),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(em.flush).not.toHaveBeenCalled();
  });

  it("does not let a caller delete a different workspace", async () => {
    const { em, workspaceService, authorization } = createWorkspaceServices();
    vi.mocked(authorization.assertCurrentWorkspace).mockImplementation(() => {
      throw new ForbiddenException();
    });
    await expect(
      workspaceService.deleteWorkspace(createTestWorkspace()),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(em.flush).not.toHaveBeenCalled();
  });

  it("rechecks delete ability after locking and refreshing the workspace", async () => {
    const { em, workspaceService, authorization } = createWorkspaceServices();
    const locked = createTestWorkspace();
    em.findOne.mockResolvedValue(locked);
    authorization.authorize.mockImplementation((_action, subject) => {
      if (subject === locked) {
        throw new ForbiddenException();
      }
    });
    await expect(
      workspaceService.deleteWorkspace(createTestWorkspace()),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(em.findOne).toHaveBeenCalledWith(
      Workspace,
      { id: locked.id },
      { refresh: true, lockMode: LockMode.PESSIMISTIC_WRITE },
    );
    expect(em.nativeDelete).not.toHaveBeenCalled();
  });

  it.each(["session", "user-key", "member-key"])(
    "clears only the revoked scope after workspace deletion with %s",
    async (kind) => {
      const { em, workspaceService } = createWorkspaceServices();
      const workspace = createTestWorkspace();
      em.findOne.mockResolvedValue(workspace);
      await RequestContext.run(
        async () => {
          const sessionContext = mockRlsContext(em);
          const user = createTestUser();
          const session = new Session();
          const key =
            kind === "member-key"
              ? new WorkspaceApiKey()
              : kind === "user-key"
                ? new UserApiKey()
                : null;
          RequestContext.set<ApiKeyRecord | null>(ApiKey, key);
          if (kind !== "member-key") {
            RequestContext.set(User, user);
          }
          if (kind === "session") {
            RequestContext.set(Session, session);
          }
          RequestContext.set(SELECTED_WORKSPACE, workspace);
          RequestContext.set(WorkspaceMember, createTestWorkspaceMember());
          em.nativeDelete.mockImplementation(() => {
            expect(em.setSessionContext).not.toHaveBeenCalled();
            expect(em.getSessionContext()).toEqual(sessionContext);
            return Promise.resolve(1);
          });
          await expect(
            workspaceService.deleteWorkspace(workspace),
          ).resolves.toBe(workspace);
          expect(
            RequestContext.get<Workspace>(SELECTED_WORKSPACE),
          ).toBeUndefined();
          expect(RequestContext.get(WorkspaceMember)).toBeUndefined();
          if (kind === "member-key") {
            expect(RequestContext.get(ApiKey)).toBeUndefined();
            expect(RequestContext.get(User)).toBeUndefined();
            expect(RequestContext.get(Session)).toBeUndefined();
            expect(RequestContext.get(AuthAbility)).toBeUndefined();
            expect(em.setSessionContext).toHaveBeenCalledWith({
              role: "anonymous",
              variables: {
                "app.auth.user.id": "",
                "app.auth.workspace.id": "",
                "app.selected.workspace.id": "",
                "app.auth.workspace_member.id": "",
              },
            });
          } else {
            expect(RequestContext.get(ApiKey)).toBe(key);
            expect(RequestContext.get(User)).toBe(user);
            if (kind === "session") {
              expect(RequestContext.get(Session)).toBe(session);
            }
            expect(em.setSessionContext).toHaveBeenCalledWith(
              expect.objectContaining({
                variables: expect.objectContaining({
                  "app.auth.workspace.id": "",
                }),
              }),
            );
          }
          expect(em.fork).not.toHaveBeenCalled();
          expect(em.nativeDelete).toHaveBeenCalledExactlyOnceWith(
            Workspace,
            {
              id: workspace.id,
            },
            undefined,
          );
        },
        { type: "test" },
      );
      expect(em.nativeUpdate).not.toHaveBeenCalled();
    },
  );

  it("does not clear workspace authorization when the scoped delete affects no row", async () => {
    const { em, workspaceService } = createWorkspaceServices();
    const workspace = createTestWorkspace();
    const member = createTestWorkspaceMember();
    em.findOne.mockResolvedValue(workspace);
    em.nativeDelete.mockResolvedValueOnce(0);
    await RequestContext.run(
      async () => {
        const session = mockRlsContext(em);
        RequestContext.set(SELECTED_WORKSPACE, workspace);
        RequestContext.set(WorkspaceMember, member);
        await expect(
          workspaceService.deleteWorkspace(workspace),
        ).rejects.toThrow("Workspace not found");
        expect(RequestContext.get<Workspace | null>(SELECTED_WORKSPACE)).toBe(
          workspace,
        );
        expect(RequestContext.get(WorkspaceMember)).toBe(member);
        expect(em.getSessionContext()).toBe(session);
        expect(em.setSessionContext).not.toHaveBeenCalled();
      },
      { type: "test" },
    );
  });
});

describe("conditional authorization", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("rejects platform queries before reading any rows with a member read grant", async () => {
    await withIdentity(async ({ workspaceService, workspace, em }) => {
      RequestContext.set(
        AuthAbility,
        new AuthAbility([
          {
            action: "read",
            subject: Workspace,
            conditions: { id: workspace.id },
          },
        ]),
      );
      await expect(
        workspaceService.getPlatformWorkspace(workspace.id),
      ).rejects.toThrow(ForbiddenException);
      await expect(
        workspaceService.getPlatformWorkspaceConnection({ first: 1 }),
      ).rejects.toThrow(ForbiddenException);
      await expect(
        workspaceService.getPlatformWorkspaceCount({}),
      ).rejects.toThrow(ForbiddenException);
      expect(em.findOne).not.toHaveBeenCalled();
      expect(em.fork).not.toHaveBeenCalled();
    });
  });

  it("checks original and proposed workspace fields", async () => {
    await withIdentity(async ({ workspaceService, workspace, em }) => {
      workspace.slug = "protected-slug";
      workspace.name = "Original";
      em.findOne.mockResolvedValue(workspace);
      RequestContext.set(
        AuthAbility,
        new AuthAbility([
          { action: "update", subject: Workspace, fields: ["name", "slug"] },
          {
            action: "update",
            subject: Workspace,
            fields: ["slug"],
            conditions: { slug: "protected-slug" },
            inverted: true,
          },
        ]),
      );
      const update = (input: { name?: string; slug?: string }) =>
        workspaceService.updateWorkspace(workspace.id, input);

      // Changing the condition itself must not evade the original denial.
      await expect(update({ slug: "public-slug" })).rejects.toThrow(
        ForbiddenException,
      );
      expect(workspace.slug).toBe("protected-slug");
      expect(em.assign).not.toHaveBeenCalled();
      expect(em.flush).not.toHaveBeenCalled();

      workspace.slug = "public-slug";
      em.findOne.mockResolvedValueOnce(
        Object.assign(new Workspace(), workspace, {
          slug: "protected-slug",
        }),
      );
      await expect(update({ slug: "renamed-slug" })).rejects.toThrow(
        ForbiddenException,
      );
      expect(em.findOne).toHaveBeenLastCalledWith(
        Workspace,
        { id: workspace.id },
        expect.objectContaining({ lockMode: LockMode.PESSIMISTIC_WRITE }),
      );
      expect(em.assign).not.toHaveBeenCalled();
      workspace.slug = "protected-slug";

      const ability = RequestContext.getOrThrow(AuthAbility);
      // A denial on another field must not block a legitimate name edit.
      await expect(update({ name: "Renamed", slug: undefined })).resolves.toBe(
        workspace,
      );
      expect(workspace.name).toBe("Renamed");
      expect(workspace.slug).toBe("protected-slug");
      em.flush.mockClear();

      // Restore the test policy after the successful commit refreshed the request.
      RequestContext.set(AuthAbility, ability);
      workspace.slug = "public-slug";
      await expect(update({ slug: "protected-slug" })).rejects.toThrow(
        ForbiddenException,
      );
      expect(em.flush).not.toHaveBeenCalled();
    });
  });

  describe("conditional service authorization", () => {
    it("checks current workspace reads against the context instance", async () => {
      await withIdentity(({ workspaceService }) => {
        const entity = RequestContext.get<Workspace | null>(SELECTED_WORKSPACE);
        if (!entity) {
          throw new Error("Missing test identity");
        }
        const read = () => workspaceService.getCurrentWorkspace();
        expect(read()).toBe(entity);
        entity.id = "blocked";
        expect(() => read()).toThrow(ForbiddenException);
        entity.id = "allowed";
        RequestContext.set(
          AuthAbility,
          new AuthAbility([
            {
              action: "read",
              subject: "Workspace",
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

    it("enforces the ownership or ability boundary for a single workspace read", async () => {
      await withIdentity(async ({ workspaceService, em, user, workspace }) => {
        const entity = Object.assign(new Workspace(), {
          id: "blocked",
          workspace,
          email: user.email,
        });
        em.findOne.mockResolvedValue(entity);
        await expect(
          workspaceService.findOne({ id: entity.id }),
        ).rejects.toThrow(ForbiddenException);
        em.findOne.mockResolvedValue(null);
        await expect(
          workspaceService.findOne({ id: entity.id }),
        ).resolves.toBeNull();
      });
    });

    it("uses the ownership or instance-ability boundary for workspace connections", async () => {
      await withIdentity(async ({ workspaceService, user }) => {
        const node = Object.assign(new Workspace(), { id: "allowed" });
        const result = {
          edges: [{ node, cursor: "cursor" }],
          pageInfo: { hasNextPage: true },
        };
        vi.spyOn(ConnectionManager.prototype, "find").mockResolvedValue(
          result as never,
        );
        const read = () =>
          workspaceService.getWorkspaceConnectionByUser(user, { first: 1 });
        const sanitizedResult = () => ({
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
        await expect(read()).resolves.toEqual(sanitizedResult());
        node.id = "blocked";
        await expect(read()).resolves.toEqual(sanitizedResult());
        expect(ConnectionManager.prototype.find).toHaveBeenLastCalledWith(
          expect.anything(),
          { first: 1 },
          expect.objectContaining({
            where: expect.objectContaining({ id: expect.anything() }),
          }),
        );
        expect(result.edges).toHaveLength(1);
      });
    });

    it("checks proposed workspace fields before creation", async () => {
      await withIdentity(async ({ em, user, workspaceService }) => {
        em.findOne.mockResolvedValue(null);
        await expect(
          workspaceService.createWorkspace(user, {
            name: "blocked",
            slug: "blocked",
          }),
        ).rejects.toThrow(ForbiddenException);
        expect(em.persist).not.toHaveBeenCalled();
      });
    });
  });
});
