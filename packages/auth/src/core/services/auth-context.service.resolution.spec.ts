import { createMongoAbility, subject } from "@casl/ability";
import { EntityManager, ref } from "@mikro-orm/core";
import { RequestContext } from "@nest-boot/request-context";
import { assert } from "vitest";

import {
  createTestAuthContext,
  stageIdentity,
} from "../../../test/fixtures/auth-context.fixture.js";
import { withAuthTestFeatures } from "../../../test/fixtures/enabled-auth-features.fixture.js";
import { persistedEntity } from "../../../test/fixtures/persisted-entity.fixture.js";
import { testRepositories } from "../../../test/fixtures/repositories.fixture.js";
import { mockRlsContext } from "../../../test/mock-rls-context.js";
import type { ApiKeyObject } from "../../api-key/dtos/api-key.object.js";
import { UserApiKey } from "../../api-key/dtos/user-api-key.object.js";
import { WorkspaceApiKey } from "../../api-key/dtos/workspace-api-key.object.js";
import { ApiKey } from "../../api-key/entities/api-key.entity.js";
import { UserApiKeyEntity } from "../../api-key/entities/user-api-key.entity.js";
import { WorkspaceApiKeyEntity } from "../../api-key/entities/workspace-api-key.entity.js";
import { AuthAbility } from "../../common/auth.ability.js";
import { serializeAbilityRules } from "../../common/utils/serialize-ability-rules.util.js";
import { Workspace } from "../../workspace/entities/workspace.entity.js";
import { WorkspaceInvitation } from "../../workspace/entities/workspace-invitation.entity.js";
import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import { SELECTED_WORKSPACE } from "../constants/auth.constants.js";
import { Session } from "../entities/session.entity.js";
import { User } from "../entities/user.entity.js";
import type { AuthModuleOptions } from "../interfaces/auth-module-options.interface.js";
import { buildRequestAbility } from "../utils/build-request-ability.util.js";
import { AuthContextService } from "./auth-context.service.js";

describe("unified request abilities", () => {
  /**
   * Returns user, workspace, and member used by the authorization fixture.
   * @returns User, workspace, and member used by the authorization fixture.
   */
  function identity() {
    const user = Object.assign(persistedEntity(new User()), {
      roles: ["admin"],
    });
    const workspace = persistedEntity(new Workspace());
    const member = Object.assign(persistedEntity(new WorkspaceMember()), {
      roles: ["owner"],
      type: "USER" as const,
      user: ref(User, user),
      workspace: ref(Workspace, workspace),
    });
    return { user, workspace, member };
  }

  describe("unified request ability", () => {
    it("intersects member permissions with workspace key grants and revokes disabled membership", async () => {
      await RequestContext.run(
        () => {
          const current = identity();
          current.member.roles = [];
          current.member.permissions = ["workspace-member:read"];
          const apiKey = Object.assign(
            persistedEntity(new WorkspaceApiKeyEntity()),
            {
              member: ref(WorkspaceMember, current.member),
              permissions: ["workspace-member:read", "workspace-member:write"],
            },
          );
          stageIdentity({ ...current, apiKey });
          expect(
            buildRequestAbility(
              withAuthTestFeatures({
                features: { workspace: { enabled: true } },
              }),
            ).can("read", current.member),
          ).toBe(true);
          expect(
            buildRequestAbility(
              withAuthTestFeatures({
                features: { workspace: { enabled: true } },
              }),
            ).can("write", current.member),
          ).toBe(false);
          current.member.permissions = [];
          stageIdentity({ member: current.member });
          expect(
            buildRequestAbility(
              withAuthTestFeatures({
                features: { workspace: { enabled: true } },
              }),
            ).can("read", current.member),
          ).toBe(false);
          current.member.status = "DISABLED";
          stageIdentity({ member: current.member });
          expect(
            buildRequestAbility(
              withAuthTestFeatures({
                features: { workspace: { enabled: true } },
              }),
            ).can("read", WorkspaceMember),
          ).toBe(false);
        },
        { type: "test" },
      );
    });

    it("applies shared restrictions after business grants using CASL declaration order", async () => {
      await RequestContext.run(
        () => {
          const current = identity();
          current.user.permissions = ["report:read"];
          current.member.permissions = ["report:read"];
          stageIdentity(current);
          const ability = buildRequestAbility(
            withAuthTestFeatures({
              features: {
                workspace: { enabled: true, permissions: ["report:read"] },
                user: { permissions: ["report:read"] },
              },
              buildAbility: ({ builder: { can, cannot }, permissions }) => {
                if (permissions.includes("report:read")) {
                  can("read", "Report");
                }
                cannot("read", "Report", { private: true });
                cannot("update", "User");
              },
            }),
          );
          expect(
            ability.can("read", subject("Report", { private: false })),
          ).toBe(true);
          expect(
            ability.can("read", subject("Report", { private: true })),
          ).toBe(false);
          expect(ability.can("update", current.user)).toBe(false);
        },
        { type: "test" },
      );
    });

    it("replaces workspace conditions instead of accumulating grants on a switch", async () => {
      await RequestContext.run(
        () => {
          const first = identity();
          stageIdentity(first);
          createTestAuthContext(
            undefined,
            withAuthTestFeatures({
              features: { workspace: { enabled: true } },
            }),
          ).refresh();
          const second = identity();
          second.member.user = ref(User, first.user);
          const em = {
            getSessionContext: vi.fn(() => ({})),
            clear: vi.fn(),
            setSessionContext: vi.fn(),
          };
          createTestAuthContext(
            em,
            withAuthTestFeatures({
              features: { workspace: { enabled: true } },
            }),
          ).update({
            selectedWorkspace: second.workspace,
            member: second.member,
          });
          const ability = RequestContext.get(AuthAbility);
          assert(ability);
          expect(ability.can("write", first.member)).toBe(false);
          expect(ability.can("write", second.member)).toBe(true);
          expect(ability.can("read", User)).toBe(true);
          expect(em.setSessionContext).toHaveBeenCalledWith({
            role: "authenticated",
            variables: {
              "app.auth.user.id": first.user.id,
              "app.auth.workspace.id": second.workspace.id,
              "app.selected.workspace.id": second.workspace.id,
              "app.auth.workspace_member.id": second.member.id,
            },
          });
        },
        { type: "test" },
      );
    });

    it("builds user and workspace rules once with the complete identity context", async () => {
      await RequestContext.run(
        () => {
          const current = identity();
          const configure = vi.fn();
          stageIdentity(current);
          const options = withAuthTestFeatures({
            features: { workspace: { enabled: true } },
            buildAbility: configure,
          });
          const authContextService = createTestAuthContext(undefined, options);
          authContextService.refresh();
          const ability = RequestContext.get(AuthAbility);
          assert(ability);
          expect(RequestContext.get(AuthAbility)).toBe(ability);
          expect(RequestContext.get(User)).toBe(current.user);
          expect(RequestContext.get(Workspace)).toBe(current.workspace);
          expect(RequestContext.get(SELECTED_WORKSPACE)).toBe(
            current.workspace,
          );
          expect(RequestContext.get(WorkspaceMember)).toBe(current.member);
          expect(configure).toHaveBeenCalledOnce();
          expect(configure.mock.calls[0][0]).toMatchObject(current);
          expect(configure.mock.calls[0][0].userPermissions).toContain(
            "user:read",
          );
          expect(configure.mock.calls[0][0].workspacePermissions).toContain(
            "workspace-member:write",
          );
          expect(ability.can("read", User)).toBe(true);
          expect(ability.can("create", Workspace)).toBe(true);
          expect(ability.can("write", current.member)).toBe(true);
        },
        { type: "test" },
      );
    });

    it("keeps workspace conditions on entities and serialized client subjects", async () => {
      await RequestContext.run(
        () => {
          const current = identity();
          stageIdentity(current);
          const ability = buildRequestAbility(
            withAuthTestFeatures({
              features: { workspace: { enabled: true } },
            }),
          );
          const restored = createMongoAbility(serializeAbilityRules(ability));
          for (const Entity of [
            WorkspaceMember,
            WorkspaceInvitation,
            WorkspaceApiKey,
          ]) {
            const own = Object.assign(new Entity(), {
              ...(Entity === WorkspaceMember ? { type: "USER" as const } : {}),
              workspace: ref(Workspace, current.workspace),
              member: ref(WorkspaceMember, current.member),
            });
            const other = Object.assign(new Entity(), {
              ...(Entity === WorkspaceMember ? { type: "USER" as const } : {}),
              workspace: ref(Workspace, persistedEntity(new Workspace())),
              member: ref(
                WorkspaceMember,
                Object.assign(persistedEntity(new WorkspaceMember()), {
                  type: "USER" as const,
                  workspace: ref(Workspace, persistedEntity(new Workspace())),
                }),
              ),
            });
            expect(ability.can("write", Entity)).toBe(true);
            expect(ability.can("write", own)).toBe(true);
            expect(ability.can("write", other)).toBe(false);
            expect(
              restored.can(
                "write",
                subject(Entity.name, {
                  workspaceId: own.workspaceId,
                  type: "USER",
                }),
              ),
            ).toBe(true);
            expect(
              restored.can(
                "write",
                subject(Entity.name, { workspaceId: other.workspaceId }),
              ),
            ).toBe(false);
          }
          expect(ability.can("update", current.workspace)).toBe(true);
          expect(ability.can("update", persistedEntity(new Workspace()))).toBe(
            false,
          );
        },
        { type: "test" },
      );
    });

    it.each(["missing", "disabled", "other-workspace", "other-user"])(
      "omits workspace grants for a %s membership",
      async (state) => {
        await RequestContext.run(
          () => {
            const current = identity();
            if (state === "disabled") {
              current.member.status = "DISABLED";
            }
            if (state === "other-workspace") {
              current.member.workspace = ref(
                Workspace,
                persistedEntity(new Workspace()),
              );
            }
            if (state === "other-user") {
              current.member.user = ref(User, persistedEntity(new User()));
            }
            stageIdentity({
              ...current,
              member: state === "missing" ? null : current.member,
            });
            const configure = vi.fn();
            const ability = buildRequestAbility(
              withAuthTestFeatures({
                features: { workspace: { enabled: true } },
                buildAbility: configure,
              }),
            );
            expect(ability.can("read", User)).toBe(true);
            expect(ability.can("write", WorkspaceMember)).toBe(false);
            expect(configure.mock.calls[0][0]).toMatchObject({
              workspace: null,
              member: null,
              workspacePermissions: [],
            });
          },
          { type: "test" },
        );
      },
    );

    it.each(["user", "workspace"] as const)(
      "accepts the same business permission from the %s source",
      async (scope) => {
        await RequestContext.run(
          () => {
            const current = identity();
            current.user.roles = [];
            current.member.roles = [];
            current[scope === "user" ? "user" : "member"].permissions = [
              "report:read",
            ];
            stageIdentity(current);
            const ability = buildRequestAbility(
              withAuthTestFeatures({
                features: {
                  workspace: { enabled: true, permissions: ["report:read"] },
                  user: { permissions: ["report:read"] },
                },
                buildAbility: ({ builder: { can }, permissions }) => {
                  if (permissions.includes("report:read")) {
                    can("read", ["PersonalReport", "WorkspaceReport"]);
                  }
                },
              }),
            );
            expect(ability.can("read", "PersonalReport")).toBe(true);
            expect(ability.can("read", "WorkspaceReport")).toBe(true);
          },
          { type: "test" },
        );
      },
    );

    it.each([UserApiKey, WorkspaceApiKey])(
      "bounds combined rules by %s credentials",
      async (Entity) => {
        await RequestContext.run(
          () => {
            const current = identity();
            const apiKey = Object.assign(
              persistedEntity(
                Entity === UserApiKey
                  ? new UserApiKeyEntity()
                  : new WorkspaceApiKeyEntity(),
              ),
              {
                permissions: ["workspace-member:read"],
                ...(Entity === UserApiKey
                  ? { user: ref(User, current.user) }
                  : { member: ref(WorkspaceMember, current.member) }),
              },
            );
            stageIdentity({ ...current, apiKey });
            const configure = vi.fn();
            const ability = buildRequestAbility(
              withAuthTestFeatures({
                features: { workspace: { enabled: true } },
                buildAbility: configure,
              }),
            );
            expect(ability.can("read", User)).toBe(false);
            expect(ability.can("read", current.member)).toBe(true);
            expect(ability.can("write", current.member)).toBe(false);
            if (Entity === WorkspaceApiKey) {
              expect(configure.mock.calls[0][0]).toMatchObject({
                user: null,
                member: current.member,
                userPermissions: [],
              });
            }
          },
          { type: "test" },
        );
      },
    );

    it("rebuilds after workspace exit, retaining user grants but removing workspace business rules", async () => {
      await RequestContext.run(
        () => {
          const current = identity();
          current.member.permissions = ["report:read"];
          const options: AuthModuleOptions = {
            features: {
              workspace: { enabled: true, permissions: ["report:read"] },
            },
            buildAbility: ({ builder: { can }, workspace, permissions }) => {
              if (workspace && permissions.includes("report:read")) {
                can("read", "Report", {
                  workspaceId: workspace.id,
                });
              }
            },
          };
          stageIdentity(current);
          createTestAuthContext(
            undefined,
            withAuthTestFeatures(options),
          ).refresh();
          expect(RequestContext.get(AuthAbility)?.can("read", "Report")).toBe(
            true,
          );
          const em = {
            getSessionContext: vi.fn(),
            clear: vi.fn(),
            setSessionContext: vi.fn(),
          };
          createTestAuthContext(
            em,
            withAuthTestFeatures(options),
          ).clearWorkspace();
          const ability = RequestContext.get(AuthAbility);
          assert(ability);
          expect(ability.can("read", User)).toBe(true);
          expect(ability.can("read", "Report")).toBe(false);
          expect(ability.can("write", WorkspaceMember)).toBe(false);
        },
        { type: "test" },
      );
    });
  });
});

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
        const apiKey = new UserApiKey(persistedEntity(new UserApiKeyEntity()));
        RequestContext.set<ApiKeyObject | null>(ApiKey, apiKey);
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
        RequestContext.set<ApiKeyObject | null>(
          ApiKey,
          new WorkspaceApiKey(persistedEntity(new WorkspaceApiKeyEntity())),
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
      permissions: ["user:read", "user:delete"],
    });
    const key = Object.assign(
      new UserApiKey(persistedEntity(new UserApiKeyEntity())),
      {
        permissions: ["user:read"],
      },
    );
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
        RequestContext.set<ApiKeyObject | null>(ApiKey, key);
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

  it("rejects identity changes inside an existing transaction", () => {
    const { service, em } = createTransitionMocks();
    em.isInTransaction.mockReturnValue(true);
    expect(() => {
      service.assertCanChange();
    }).toThrow("outside an active transaction");
    expect(em.setSessionContext).not.toHaveBeenCalled();
  });

  it("replaces stale identity and abilities when adopting a newly issued session and rejects invalid/banned sessions", async () => {
    const user = Object.assign(persistedEntity(new User()), {
      id: "new-user",
      permissions: ["user:read"],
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
        RequestContext.set<ApiKeyObject | null>(
          ApiKey,
          new WorkspaceApiKey(persistedEntity(new WorkspaceApiKeyEntity())),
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
      undefined,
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
