import { EntityManager } from "@mikro-orm/core";
import { RequestContext } from "@nest-boot/request-context";

import { withAuthTestFeatures } from "../../../test/fixtures/enabled-auth-features.fixture.js";
import { persistedEntity } from "../../../test/fixtures/persisted-entity.fixture.js";
import { testRepositories } from "../../../test/fixtures/repositories.fixture.js";
import { mockRlsContext } from "../../../test/mock-rls-context.js";
import { ApiKey } from "../../api-key/entities/api-key.entity.js";
import { UserApiKey } from "../../api-key/entities/user-api-key.entity.js";
import { WorkspaceApiKey } from "../../api-key/entities/workspace-api-key.entity.js";
import type { ApiKeyRecord } from "../../api-key/types/api-key-record.type.js";
import { AuthAbility } from "../../common/auth.ability.js";
import { Workspace } from "../../workspace/entities/workspace.entity.js";
import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import { SELECTED_WORKSPACE } from "../constants/auth.constants.js";
import { Session } from "../entities/session.entity.js";
import { User } from "../entities/user.entity.js";
import type { AuthModuleOptions } from "../interfaces/auth-module-options.interface.js";
import { AuthContextService } from "./auth-context.service.js";

describe("session transitions and profile reloads", () => {
  /**
   * Creates an AuthContextService instance backed by an EntityManager mock.
   * @param findOne - Mock implementation for `em.findOne`.
   * @param options - Authentication module configuration.
   * @returns Service under test and its EntityManager mock.
   */
  function createTransitionMocks(
    findOne = vi.fn(),
    options: AuthModuleOptions = { features: { workspace: { enabled: true } } },
  ) {
    const em = {
      getContext: vi.fn().mockReturnThis(),
      getSessionContext: vi.fn(),
      getTransactionContext: vi.fn(),
      clear: vi.fn(),
      setSessionContext: vi.fn(),
      isInTransaction: vi.fn(),
      fork: vi.fn(),
      findOne,
    };
    const service = new AuthContextService(
      testRepositories(em).workspace,
      testRepositories(em).session,
      testRepositories(em).user,
      testRepositories(em).workspaceMember,
      em as unknown as EntityManager,
      withAuthTestFeatures(options),
    );
    return { em, service };
  }

  it("does not replace API-key or anonymous identity while revalidating a session", async () => {
    const { service, em } = createTransitionMocks();
    await service.revalidateSession();
    await RequestContext.run(
      async () => {
        const apiKey = persistedEntity(new UserApiKey());
        RequestContext.set<ApiKeyRecord | null>(ApiKey, apiKey);
        await service.revalidateSession();
        expect(RequestContext.get(ApiKey)).toBe(apiKey);
      },
      { type: "test" },
    );
    expect(em.findOne).not.toHaveBeenCalled();
    expect(em.setSessionContext).not.toHaveBeenCalled();
  });

  it.each(["valid", "deleted", "failure"] as const)(
    "revalidates a %s session after password reset and fails closed",
    async (state) => {
      const user = Object.assign(persistedEntity(new User()), {
        id: "user",
      });
      const session = Object.assign(persistedEntity(new Session()), {
        id: "session",
        token: "token",
        user,
      });
      const findOne = vi.fn();
      const { service, em } = createTransitionMocks(findOne);
      mockRlsContext(em);
      if (state === "failure") {
        findOne.mockRejectedValue(new Error("Database unavailable"));
      } else {
        findOne.mockResolvedValue(state === "valid" ? session : null);
      }
      await RequestContext.run(
        async () => {
          const ability = new AuthAbility([
            { action: "manage", subject: "all" },
          ]);
          RequestContext.set(User, user);
          RequestContext.set(Session, session);
          RequestContext.set(
            SELECTED_WORKSPACE,
            persistedEntity(new Workspace()),
          );
          RequestContext.set(AuthAbility, ability);
          if (state === "failure") {
            await expect(service.revalidateSession()).rejects.toThrow(
              "Database unavailable",
            );
          } else {
            await service.revalidateSession();
          }
          expect(findOne).toHaveBeenCalledWith(
            Session,
            {
              id: session.id,
              token: session.token,
              expiresAt: { $gt: expect.any(Date) },
            },
            { refresh: true },
          );
          if (state === "valid") {
            expect(RequestContext.get(Session)).toBe(session);
            expect(RequestContext.get(AuthAbility)).toBe(ability);
            expect(em.setSessionContext).not.toHaveBeenCalled();
          } else {
            expect(RequestContext.get(Session)).toBeUndefined();
            expect(RequestContext.get(User)).toBeUndefined();
            expect(
              RequestContext.get<Workspace | null>(SELECTED_WORKSPACE),
            ).toBeInstanceOf(Workspace);
            expect(RequestContext.get(AuthAbility)).toBeUndefined();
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
        { type: "test" },
      );
    },
  );

  it("revokes the replacement identity when its ability cannot be built", async () => {
    const user = Object.assign(persistedEntity(new User()), {
      id: "replacement",
    });
    const session = Object.assign(persistedEntity(new Session()), {
      user,
      token: "replacement",
      expiresAt: new Date(Date.now() + 60000),
    });
    const { service, em } = createTransitionMocks(
      vi.fn().mockResolvedValueOnce(session).mockResolvedValueOnce(user),
      {
        features: { workspace: { enabled: true } },
        buildAbility: () => {
          throw new Error("Invalid rules");
        },
        user: {},
      },
    );
    mockRlsContext(em);
    await RequestContext.run(
      async () => {
        RequestContext.set(User, persistedEntity(new User()));
        RequestContext.set(Session, persistedEntity(new Session()));
        await expect(service.adoptSession("replacement")).rejects.toThrow(
          "Invalid rules",
        );
        expect(RequestContext.get(User)).toBeUndefined();
        expect(RequestContext.get(Session)).toBeUndefined();
        expect(RequestContext.get(AuthAbility)).toBeUndefined();
        expect(em.setSessionContext).toHaveBeenLastCalledWith({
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
  });

  it("hydrates registration results without authenticating the request or widening its database scope", async () => {
    const { service, em } = createTransitionMocks();
    const session = mockRlsContext(em);
    const user = Object.assign(persistedEntity(new User()), {
      id: "registered-user",
    });
    const fork = em.fork() as EntityManager;
    em.fork.mockClear();
    const findOneOrFail = vi.fn().mockResolvedValue(user);
    Object.assign(fork, { findOneOrFail });
    await RequestContext.run(
      async () => {
        RequestContext.set(EntityManager, em as unknown as EntityManager);
        await expect(service.loadRegisteredUser(user.id)).resolves.toBe(user);
        await service.reloadUser();
        expect(findOneOrFail).toHaveBeenCalledExactlyOnceWith(
          User,
          {
            id: user.id,
          },
          { failHandler: expect.any(Function) },
        );
        expect(RequestContext.get(User)).toBeUndefined();
        expect(RequestContext.get(Session)).toBeUndefined();
        expect(RequestContext.get(EntityManager)).toBe(em);
        expect(em.getSessionContext()).toBe(session);
        expect(em.setSessionContext).not.toHaveBeenCalled();
        expect(em.findOne).not.toHaveBeenCalled();
      },
      { type: "test" },
    );
  });

  it("clears identity, abilities and database scope on sign-out", async () => {
    const { service, em } = createTransitionMocks();
    mockRlsContext(em);
    await RequestContext.run(
      () => {
        RequestContext.set(User, persistedEntity(new User()));
        RequestContext.set(Session, persistedEntity(new Session()));
        RequestContext.set(
          SELECTED_WORKSPACE,
          persistedEntity(new Workspace()),
        );
        RequestContext.set(
          WorkspaceMember,
          persistedEntity(new WorkspaceMember()),
        );
        RequestContext.set<ApiKeyRecord | null>(
          ApiKey,
          persistedEntity(new WorkspaceApiKey()),
        );
        RequestContext.set(
          AuthAbility,
          new AuthAbility([
            { action: "read", subject: User },
            { action: "delete", subject: Workspace },
          ]),
        );
        service.clear();
        for (const token of [User, Session, WorkspaceMember]) {
          expect(RequestContext.get(token)).toBeUndefined();
        }
        expect(RequestContext.get(ApiKey)).toBeUndefined();
        expect(RequestContext.get(AuthAbility)).toBeUndefined();
        expect(em.setSessionContext).toHaveBeenCalledExactlyOnceWith({
          role: "anonymous",
          variables: {
            "app.auth.user.id": "",
            "app.auth.workspace.id": "",
            "app.selected.workspace.id": RequestContext.get<Workspace | null>(
              SELECTED_WORKSPACE,
            )?.id,
            "app.auth.workspace_member.id": "",
          },
        });
      },
      { type: "test" },
    );
  });

  it("reloads the current user profile without dropping its API-key permission ceiling", async () => {
    const user = Object.assign(persistedEntity(new User()), {
      id: "user",
      name: "New name",
      permissions: ["admin.user:read", "admin.user:delete"],
    });
    const key = Object.assign(persistedEntity(new UserApiKey()), {
      permissions: ["admin.user:read"],
    });
    const findOne = vi.fn().mockResolvedValue(user);
    const { service, em } = createTransitionMocks(findOne);
    mockRlsContext(em).variables = {
      "app.auth.user.id": user.id,
      "app.auth.workspace.id": "",
      "app.selected.workspace.id": "",
      "app.auth.workspace_member.id": "",
    };
    await RequestContext.run(
      async () => {
        RequestContext.set(
          User,
          Object.assign(persistedEntity(new User()), {
            id: user.id,
            name: "Old name",
          }),
        );
        RequestContext.set<ApiKeyRecord | null>(ApiKey, key);
        await service.reloadUser();
        expect(findOne).toHaveBeenCalledWith(
          User,
          { id: user.id },
          { refresh: true },
        );
        expect(RequestContext.get(User)).toBe(user);
        expect(RequestContext.get(ApiKey)).toBe(key);
        expect(RequestContext.get(AuthAbility)?.can("read", User)).toBe(true);
        expect(RequestContext.get(AuthAbility)?.can("delete", User)).toBe(
          false,
        );
        expect(em.setSessionContext).not.toHaveBeenCalled();
        findOne.mockResolvedValueOnce(null);
        await expect(service.reloadUser()).rejects.toThrow(
          "no longer available",
        );
        expect(RequestContext.get(User)).toBeUndefined();
        expect(RequestContext.get(ApiKey)).toBeUndefined();
        expect(em.setSessionContext).toHaveBeenLastCalledWith({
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
  });

  it("allows identity changes only outside a transaction", () => {
    const { service, em } = createTransitionMocks();
    em.isInTransaction.mockReturnValue(false);
    expect(() => {
      service.assertCanChange();
    }).not.toThrow();
    em.isInTransaction.mockReturnValue(true);
    expect(() => {
      service.assertCanChange();
    }).toThrow("outside an active transaction");
    expect(em.setSessionContext).not.toHaveBeenCalled();
  });

  it("replaces stale identity and abilities when adopting a newly issued session and rejects invalid/banned sessions", async () => {
    const user = Object.assign(persistedEntity(new User()), {
      id: "new-user",
      permissions: ["admin.user:read"],
    });
    const session = Object.assign(persistedEntity(new Session()), {
      user: { id: user.id },
      token: "new-token",
    });
    const findOne = vi
      .fn()
      .mockResolvedValueOnce(session)
      .mockResolvedValueOnce(user)
      .mockResolvedValueOnce(null);
    const { service, em } = createTransitionMocks(findOne);
    await RequestContext.run(
      async () => {
        RequestContext.set(User, persistedEntity(new User()));
        RequestContext.set<ApiKeyRecord | null>(
          ApiKey,
          persistedEntity(new WorkspaceApiKey()),
        );
        RequestContext.set(
          SELECTED_WORKSPACE,
          Object.assign(persistedEntity(new Workspace()), {
            id: "old-workspace",
          }),
        );
        RequestContext.set(
          WorkspaceMember,
          persistedEntity(new WorkspaceMember()),
        );
        RequestContext.set(AuthAbility, new AuthAbility());
        await expect(service.adoptSession("new-token")).resolves.toBe(user);
        expect(findOne).toHaveBeenCalledWith(
          User,
          { id: session.user.id },
          undefined,
        );
        expect(RequestContext.get(Session)).toBe(session);
        expect(RequestContext.get(User)).toBe(user);
        expect(RequestContext.get(ApiKey)).toBeUndefined();
        expect(RequestContext.get(WorkspaceMember)).toBeUndefined();
        expect(RequestContext.get(AuthAbility)).toBeInstanceOf(AuthAbility);
        expect(RequestContext.get(AuthAbility)?.can("update", Workspace)).toBe(
          false,
        );
        expect(em.setSessionContext).toHaveBeenCalledWith({
          role: "authenticated",
          variables: {
            "app.auth.user.id": "new-user",
            "app.auth.workspace.id": "",
            "app.selected.workspace.id": "old-workspace",
            "app.auth.workspace_member.id": "",
          },
        });
      },
      { type: "test" },
    );

    const invalidFindOne = vi.fn().mockResolvedValue(null);
    const { service: invalidService, em: invalidEm } =
      createTransitionMocks(invalidFindOne);
    await expect(invalidService.adoptSession("invalid")).rejects.toThrow(
      "not valid",
    );
    expect(invalidFindOne).toHaveBeenCalledWith(
      Session,
      {
        token: "invalid",
        expiresAt: { $gt: expect.any(Date) },
      },
      { populate: ["token"] },
    );
    invalidFindOne.mockResolvedValueOnce({ user: { id: "deleted" } });
    await expect(invalidService.adoptSession("deleted-user")).rejects.toThrow(
      "not valid",
    );
    invalidFindOne
      .mockResolvedValueOnce({ user: { id: "banned" } })
      .mockResolvedValueOnce({ banned: true });
    await expect(invalidService.adoptSession("banned-token")).rejects.toThrow(
      "not valid",
    );
    expect(invalidEm.setSessionContext).not.toHaveBeenCalled();
  });
});
