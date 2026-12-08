import { EntityManager, LockMode } from "@mikro-orm/core";
import { ConnectionManager } from "@nest-boot/graphql-connection";
import { RequestContext } from "@nest-boot/request-context";
import { ForbiddenException, NotFoundException } from "@nestjs/common";
import type { Mocked } from "vitest";

import { createTestAuthContext } from "../../../test/fixtures/auth-context.fixture.js";
import { withIdentity } from "../../../test/fixtures/conditional-authorization.fixture.js";
import { mockAuthorization } from "../../../test/mock-authorization.js";
import { mockRlsContext } from "../../../test/mock-rls-context.js";
import type { ApiKeyObject } from "../../api-key/dtos/api-key.object.js";
import { WorkspaceApiKey } from "../../api-key/dtos/workspace-api-key.object.js";
import { ApiKey } from "../../api-key/entities/api-key.entity.js";
import { omitCredentials } from "../../common/utils/omit-credentials.util.js";
import { Workspace } from "../../workspace/entities/workspace.entity.js";
import { WorkspaceInvitation } from "../../workspace/entities/workspace-invitation.entity.js";
import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import { SessionConnection } from "../dtos/session.connection.js";
import { Session } from "../entities/session.entity.js";
import { User } from "../entities/user.entity.js";
import { SessionService } from "./session.service.js";

describe("session management", () => {
  describe("SessionService management", () => {
    it.each(["one", "all", "impersonator"] as const)(
      "rejects current %s revocation in an external transaction without RLS before writing",
      async (scope) => {
        const { em, service } = createService();
        const user = Object.assign(new User(), { id: "self" });
        const administrator = Object.assign(new User(), {
          id: "administrator",
        });
        const session = Object.assign(new Session(), {
          id: "current",
          user,
          impersonatedBy: scope === "impersonator" ? administrator : null,
        });
        em.isInTransaction.mockReturnValue(true);
        await RequestContext.run(
          async () => {
            RequestContext.set(User, user);
            RequestContext.set(Session, session);
            await expect(
              scope === "one"
                ? service.revokeSession(user, session.id)
                : service.revokeUserSessions(
                    scope === "impersonator" ? administrator : user,
                  ),
            ).rejects.toThrow(
              "Revoke the current session outside an active transaction",
            );
            expect(em.transactional).not.toHaveBeenCalled();
            expect(em.remove).not.toHaveBeenCalled();
            expect(em.nativeDelete).not.toHaveBeenCalled();
            expect(RequestContext.get(User)).toBe(user);
            expect(RequestContext.get(Session)).toBe(session);
          },
          { type: "test" },
        );
      },
    );
    it.each(["one", "all", "impersonator"] as const)(
      "publishes administrative %s revocation only after a successful commit",
      async (scope) => {
        const { em, service } = createService();
        const user = Object.assign(new User(), { id: "self" });
        const target =
          scope === "impersonator"
            ? Object.assign(new User(), { id: "administrator" })
            : user;
        const session = Object.assign(new Session(), {
          id: "current",
          user,
          impersonatedBy: scope === "impersonator" ? target : null,
        });
        em.findOne.mockResolvedValue(session);
        em.find.mockResolvedValue([session]);
        const context = mockRlsContext(em);
        const revoke = () =>
          scope === "one"
            ? service.revokeSession(user, session.id)
            : service.revokeUserSessions(target);
        await RequestContext.run(
          async () => {
            RequestContext.set(User, user);
            RequestContext.set(Session, session);
            em.isInTransaction.mockReturnValue(true);
            await expect(revoke()).rejects.toThrow("active RLS transaction");
            expect(em.remove).not.toHaveBeenCalled();
            expect(em.nativeDelete).not.toHaveBeenCalled();
            em.isInTransaction.mockReturnValue(false);
            const persistence = scope === "one" ? em.flush : em.nativeDelete;
            persistence.mockRejectedValueOnce(new Error("Persistence failed"));
            await expect(revoke()).rejects.toThrow("Persistence failed");
            expect(RequestContext.get(User)).toBe(user);
            expect(RequestContext.get(Session)).toBe(session);
            expect(em.getSessionContext()).toEqual(context);
            expect(em.setSessionContext).not.toHaveBeenCalled();
            em.nativeDelete.mockResolvedValue(1);
            await revoke();
            expect(RequestContext.get(User)).toBeUndefined();
            expect(RequestContext.get(Session)).toBeUndefined();
            expect(em.setSessionContext).toHaveBeenCalledWith({
              role: "anonymous",
              variables: {
                "app.auth.user.id": "",
                "app.auth.workspace.id": "",
                "app.selected.workspace.id": "",
                "app.auth.workspace_member.id": "",
              },
            });
          },
          { type: "test" },
        );
      },
    );
    it("authorizes administrative revocation before looking up the user", async () => {
      const { em, service, authorization } = createService();
      const user = Object.assign(new User(), { id: "target" });
      em.findOne.mockResolvedValue(user);
      em.find.mockResolvedValue([
        Object.assign(new Session(), { id: "one", user }),
        Object.assign(new Session(), { id: "two", user }),
      ]);
      em.nativeDelete.mockResolvedValue(2);
      await expect(service.revokeUserSessions(user.id)).resolves.toBe(2);
      expect(authorization.authorize).toHaveBeenCalledWith("revoke", Session);
      expect(authorization.authorize).not.toHaveBeenCalledWith("get", User);
      expect(em.findOne).toHaveBeenCalledWith(
        User,
        { id: user.id },
        { refresh: true },
      );
      authorization.authorize.mockImplementation(() => {
        throw new ForbiddenException();
      });
      em.findOne.mockClear();
      em.nativeDelete.mockClear();
      await expect(service.revokeUserSessions(user.id)).rejects.toThrow(
        ForbiddenException,
      );
      await expect(service.revokeSession(user.id, "session")).rejects.toThrow(
        ForbiddenException,
      );
      expect(em.findOne).not.toHaveBeenCalled();
      expect(em.nativeDelete).not.toHaveBeenCalled();
    });
    it("rejects missing revocation targets without deleting any sessions", async () => {
      const { em, service } = createService();
      em.findOne.mockResolvedValue(null);
      await expect(service.revokeUserSessions("missing")).rejects.toThrow(
        NotFoundException,
      );
      await expect(service.revokeSession("missing", "session")).rejects.toThrow(
        NotFoundException,
      );
      expect(em.nativeDelete).not.toHaveBeenCalled();
      expect(em.remove).not.toHaveBeenCalled();
    });
    it("authorizes the impersonator profile separately from the parent session", async () => {
      const { em, service, authorization } = createService();
      const user = Object.assign(new User(), { id: "self" });
      const impersonator = Object.assign(new User(), { id: "admin" });
      const session = Object.assign(new Session(), {
        user: { id: user.id },
        impersonatedBy: impersonator,
      });
      const scope = mockRlsContext(em);
      em.findOne.mockResolvedValue(impersonator);
      await RequestContext.run(
        async () => {
          RequestContext.set(User, user);
          await expect(service.getSessionImpersonator(session)).resolves.toBe(
            impersonator,
          );
          expect(em.findOne).toHaveBeenCalledWith(User, { id: "admin" });
          expect(authorization.authorize).toHaveBeenCalledWith("read", User);
          expect(authorization.authorize).toHaveBeenCalledWith(
            "read",
            impersonator,
          );
          authorization.authorize.mockImplementationOnce(() => {
            throw new ForbiddenException();
          });
          em.findOne.mockClear();
          await expect(service.getSessionImpersonator(session)).rejects.toThrow(
            ForbiddenException,
          );
          expect(em.findOne).not.toHaveBeenCalled();
          em.findOne.mockResolvedValue(null);
          await expect(
            service.getSessionImpersonator(session),
          ).resolves.toBeNull();
          em.findOne.mockClear();
          await expect(
            service.getSessionImpersonator(
              Object.assign(new Session(), { user: { id: user.id } }),
            ),
          ).resolves.toBeNull();
          expect(em.findOne).not.toHaveBeenCalled();
          RequestContext.set<ApiKeyObject | null>(
            ApiKey,
            new WorkspaceApiKey(new ApiKey()),
          );
          authorization.authorize.mockImplementation(() => {
            throw new ForbiddenException();
          });
          await expect(service.getSessionImpersonator(session)).rejects.toThrow(
            ForbiddenException,
          );
          expect(em.findOne).not.toHaveBeenCalled();
        },
        { type: "test" },
      );
      expect(em.fork).not.toHaveBeenCalled();
      expect(em.getSessionContext()).toEqual(scope);
    });
    it("paginates own sessions without admin permission, but checks delegated and foreign access", async () => {
      const { service, em, authorization } = createService();
      const user = Object.assign(new User(), { id: "self" });
      const context = mockRlsContext(em);
      const session = Object.assign(new Session(), {
        token: "already-hydrated-token",
        user,
      });
      const result = {
        edges: [{ cursor: "cursor", node: session }],
        pageInfo: {},
      };
      const find = vi
        .spyOn(ConnectionManager.prototype, "find")
        .mockResolvedValue(result as never);
      try {
        await RequestContext.run(
          async () => {
            RequestContext.set(User, user);
            const connection = await service.getSessionConnectionByUser(user, {
              first: 2,
            });
            expect(connection.edges[0].node).not.toHaveProperty("token");
            expect(connection.edges[0].node).toBeInstanceOf(Session);
            expect(session.token).toBe("already-hydrated-token");
            expect(connection.pageInfo).toBe(result.pageInfo);
            expect(authorization.authorize).not.toHaveBeenCalled();
            expect(find).toHaveBeenCalledWith(
              SessionConnection,
              { first: 2 },
              {
                where: { user: "self", expiresAt: { $gt: expect.any(Date) } },
                exclude: ["token"],
              },
            );
            expect(em.fork).not.toHaveBeenCalled();
            expect(em.getSessionContext()).toEqual(context);
            vi.mocked(authorization.authorize).mockImplementation(() => {
              throw new ForbiddenException();
            });
            await expect(
              service.getSessionConnectionByUser(
                Object.assign(new User(), { id: "other" }),
                { first: 2 },
              ),
            ).rejects.toThrow(ForbiddenException);
            RequestContext.set<ApiKeyObject | null>(
              ApiKey,
              new WorkspaceApiKey(new ApiKey()),
            );
            await expect(
              service.getSessionConnectionByUser(user, { first: 2 }),
            ).rejects.toThrow(ForbiddenException);
          },
          { type: "test" },
        );
      } finally {
        find.mockRestore();
      }
    });
    it("revokes user sessions", async () => {
      const { em, service } = createService();
      const user = Object.assign(new User(), { id: "user-1" });
      const session = Object.assign(new Session(), {
        id: "session-1",
        token: "session-token",
        user,
      });
      em.findOne.mockResolvedValue(session);
      em.find.mockResolvedValue([
        session,
        Object.assign(new Session(), { id: "session-2", user }),
      ]);
      em.nativeDelete.mockResolvedValue(2);
      await expect(service.revokeSession(user, session.id)).resolves.toBe(true);
      em.findOne.mockResolvedValueOnce(null);
      await expect(service.revokeSession(user, "missing")).resolves.toBe(false);
      await expect(service.revokeUserSessions(user)).resolves.toBe(2);
      expect(em.findOne).toHaveBeenCalledWith(
        Session,
        { id: session.id, user: "user-1" },
        { filters: false, lockMode: LockMode.PESSIMISTIC_WRITE },
      );
      expect(em.remove).toHaveBeenCalledWith(session);
      expect(em.find).toHaveBeenCalledWith(
        Session,
        {
          $or: [{ user: "user-1" }, { impersonatedBy: user }],
        },
        { filters: false, lockMode: LockMode.PESSIMISTIC_WRITE },
      );
      expect(em.nativeDelete).toHaveBeenCalledWith(Session, {
        id: { $in: [session.id, "session-2"] },
      });
      em.find.mockResolvedValueOnce([]);
      em.nativeDelete.mockClear();
      await expect(service.revokeUserSessions(user)).resolves.toBe(0);
      expect(em.nativeDelete).not.toHaveBeenCalled();
    });
  });
  /**
   * Returns test service and its mocked dependencies.
   * @returns Test service and its mocked dependencies.
   */
  function createService() {
    const em = {
      getContext: vi.fn().mockReturnThis(),
      setSessionContext: vi.fn(),
      getSessionContext:
        vi.fn<() => import("@mikro-orm/core").SessionContext | undefined>(),
      isInTransaction: vi.fn(() => false),
      fork: vi.fn(),
      find: vi.fn(),
      findOne: vi.fn(),
      flush: vi.fn(),
      nativeDelete: vi.fn(),
      remove: vi.fn(),
      transactional: vi.fn(),
    } as unknown as Mocked<EntityManager>;
    em.remove.mockReturnValue(em);
    em.transactional.mockImplementation(async (callback) => await callback(em));
    const authorization = mockAuthorization();
    return {
      em,
      authorization,
      service: new SessionService({}, em, createTestAuthContext(em, {})),
    };
  }
});

describe("conditional authorization", () => {
  describe("conditional service authorization", () => {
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
      ).filter((_row, index) => index === 5),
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
                          Object.assign(new User(), { id: "other" }),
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
    it.each(["one", "all"] as const)(
      "checks every session before administrative %s revocation",
      async (scope) => {
        await withIdentity(async ({ em, user, sessionService }) => {
          const allowed = Object.assign(new Session(), { id: "allowed", user });
          const blocked = Object.assign(new Session(), { id: "blocked", user });
          em.findOne.mockResolvedValue(blocked);
          em.find.mockResolvedValue([allowed, blocked]);
          const revoke = () =>
            scope === "one"
              ? sessionService.revokeSession(user, blocked.id)
              : sessionService.revokeUserSessions(user);
          await expect(revoke()).rejects.toThrow(ForbiddenException);
          expect(em.nativeDelete).not.toHaveBeenCalled();
          expect(em.remove).not.toHaveBeenCalled();
          expect(em.flush).not.toHaveBeenCalled();
        });
      },
    );
  });
});
