import { createMongoAbility, subject } from "@casl/ability";
import { type EntityManager, ref, type SessionContext } from "@mikro-orm/core";
import { RequestContext } from "@nest-boot/request-context";
import { ForbiddenException } from "@nestjs/common";
import { assert } from "vitest";

import {
  createTestAuthContext,
  stageIdentity,
} from "../../test/fixtures/auth-context.fixture.js";
import { withAuthTestFeatures } from "../../test/fixtures/enabled-auth-features.fixture.js";
import { persistedEntity } from "../../test/fixtures/persisted-entity.fixture.js";
import { ApiKey } from "../api-key/entities/api-key.entity.js";
import type { ApiKeyObject } from "../api-key/objects/api-key.object.js";
import { UserApiKey } from "../api-key/objects/user-api-key.object.js";
import { WorkspaceApiKey } from "../api-key/objects/workspace-api-key.object.js";
import { AuthAbility } from "../common/auth.ability.js";
import { assertApiKeyPermissionCeiling } from "../common/utils/assert-api-key-permission-ceiling.util.js";
import { can } from "../common/utils/can.util.js";
import { canGrantPermissions } from "../common/utils/can-grant-permissions.util.js";
import { omitCredentials } from "../common/utils/omit-credentials.util.js";
import { resolveRequestPermissions } from "../common/utils/resolve-request-permissions.util.js";
import { serializeAbilityRules } from "../common/utils/serialize-ability-rules.util.js";
import { Workspace } from "../workspace/entities/workspace.entity.js";
import { WorkspaceInvitation } from "../workspace/entities/workspace-invitation.entity.js";
import { WorkspaceMember } from "../workspace/entities/workspace-member.entity.js";
import { SELECTED_WORKSPACE } from "./constants/auth.constants.js";
import { Session } from "./entities/session.entity.js";
import { User } from "./entities/user.entity.js";
import type { AuthModuleOptions } from "./interfaces/auth-module-options.interface.js";
import { buildRequestAbility } from "./utils/build-request-ability.util.js";

/**
 * Returns entity manager mock that tracks the active session context.
 * @returns Entity manager mock that tracks the active session context.
 */
function manager() {
  let context: SessionContext = { role: "authenticated" };
  return {
    getSessionContext: vi.fn(() => context),
    setSessionContext: vi.fn((scope: SessionContext) => {
      context = {
        role: scope.role ?? context.role,
        variables: { ...context.variables, ...scope.variables },
      };
    }),
  } as unknown as EntityManager;
}

describe("AuthContext", () => {
  describe.each([
    "session",
    "user-key",
    "user-member-key",
    "service-account-key",
  ])("%s workspace identity", (credential) => {
    it.each([
      "active",
      "disabled",
      "wrong-workspace",
      "wrong-owner",
      "no-member",
      "no-workspace",
    ])(
      "uses the same %s member for abilities, delegation and database scope",
      async (state) => {
        const em = manager();
        const options = { workspace: { enabled: true } };
        const workspace = persistedEntity(new Workspace());
        const user =
          credential === "service-account-key"
            ? null
            : Object.assign(persistedEntity(new User()), { roles: ["admin"] });
        const member = Object.assign(persistedEntity(new WorkspaceMember()), {
          user,
          workspace,
          type: user ? "USER" : "SERVICE_ACCOUNT",
          roles: ["owner"],
          status: state === "disabled" ? "DISABLED" : "ACTIVE",
        });
        const apiKey =
          credential === "session"
            ? null
            : credential === "user-key"
              ? Object.assign(persistedEntity(new ApiKey()), {
                  user,
                  permissions: [],
                })
              : Object.assign(persistedEntity(new ApiKey()), {
                  member,
                  permissions: [],
                });
        if (state === "wrong-workspace") {
          Object.assign(member, {
            workspace: persistedEntity(new Workspace()),
          });
        }
        if (state === "wrong-owner") {
          if (apiKey?.ownerType === "workspace_member") {
            Object.assign(apiKey, {
              member: persistedEntity(new WorkspaceMember()),
            });
          } else {
            Object.assign(member, { user: persistedEntity(new User()) });
          }
        }
        const valid = state === "active";
        await RequestContext.run(
          () => {
            stageIdentity({
              user,
              apiKey,
              session:
                credential === "session"
                  ? persistedEntity(new Session())
                  : null,
              member: state === "no-member" ? null : member,
              workspace: state === "no-workspace" ? null : workspace,
            });
            createTestAuthContext(
              undefined,
              withAuthTestFeatures(options),
            ).refresh();
            expect(can("delete", Workspace)).toBe(valid);
            expect(
              canGrantPermissions(withAuthTestFeatures(options), "workspace", [
                "workspace:delete",
              ]),
            ).toBe(valid);
            expect(can("read", User)).toBe(
              credential === "session" || credential === "user-key",
            );
            createTestAuthContext(em, withAuthTestFeatures(options)).initialize(
              {},
            );
            expect(RequestContext.get(Workspace)).toBe(
              valid ? workspace : undefined,
            );
            expect(RequestContext.get<Workspace>(SELECTED_WORKSPACE)).toBe(
              state === "no-workspace" ? undefined : workspace,
            );
            expect(em.setSessionContext).toHaveBeenLastCalledWith({
              role: "authenticated",
              variables: {
                "app.auth.user.id": user?.id ?? "",
                "app.auth.workspace.id": valid ? workspace.id : "",
                "app.selected.workspace.id":
                  state === "no-workspace" ? "" : workspace.id,
                "app.auth.workspace_member.id": valid ? member.id : "",
              },
            });
          },
          { type: "test" },
        );
      },
    );
  });
  it("preserves anonymous workspace selection without granting membership", async () => {
    const em = manager();
    const workspace = persistedEntity(new Workspace());
    const member = Object.assign(persistedEntity(new WorkspaceMember()), {
      user: persistedEntity(new User()),
      workspace,
      roles: ["owner"],
    });
    await RequestContext.run(
      () => {
        const options = { workspace: { enabled: true } };
        stageIdentity({ workspace, member });
        createTestAuthContext(
          undefined,
          withAuthTestFeatures(options),
        ).refresh();
        expect(RequestContext.get(AuthAbility)?.can("read", Workspace)).toBe(
          false,
        );
        expect(
          canGrantPermissions(withAuthTestFeatures(options), "workspace", [
            "workspace:read",
          ]),
        ).toBe(false);
        const buildAbility = vi.fn(({ builder: rules, permissions }) => {
          rules.can("read", "PublicPost");
          if (permissions.includes("post:read")) {
            rules.can("read", "PrivatePost");
          }
        });
        createTestAuthContext(
          em,
          withAuthTestFeatures({
            workspace: { enabled: true },
            user: { permissions: ["post:read"] },
            buildAbility,
          }),
        ).initialize({});
        expect(RequestContext.get(AuthAbility)?.can("read", "PublicPost")).toBe(
          true,
        );
        expect(
          RequestContext.get(AuthAbility)?.can("read", "PrivatePost"),
        ).toBe(false);
        expect(buildAbility).toHaveBeenCalledWith(
          expect.objectContaining({
            user: null,
            workspace: null,
            permissions: [],
          }),
        );
        expect(RequestContext.get(Workspace)).toBeUndefined();
        expect(RequestContext.get<Workspace | null>(SELECTED_WORKSPACE)).toBe(
          workspace,
        );
        expect(em.setSessionContext).toHaveBeenCalledWith({
          role: "anonymous",
          variables: {
            "app.auth.user.id": "",
            "app.auth.workspace.id": "",
            "app.selected.workspace.id": workspace.id,
            "app.auth.workspace_member.id": "",
          },
        });
      },
      { type: "test" },
    );
  });
  it("synchronizes member switches in the same workspace and clears revoked membership", async () => {
    const em = manager();
    const workspace = persistedEntity(new Workspace());
    const user = persistedEntity(new User());
    const first = Object.assign(persistedEntity(new WorkspaceMember()), {
      user,
      workspace,
    });
    const second = Object.assign(persistedEntity(new WorkspaceMember()), {
      user,
      workspace,
    });
    await RequestContext.run(
      () => {
        stageIdentity({ user, workspace, member: first });
        createTestAuthContext(
          em,
          withAuthTestFeatures({ workspace: { enabled: true } }),
        ).initialize({});
        expect(em.setSessionContext).toHaveBeenLastCalledWith({
          role: "authenticated",
          variables: {
            "app.auth.user.id": user.id,
            "app.auth.workspace.id": workspace.id,
            "app.selected.workspace.id": workspace.id,
            "app.auth.workspace_member.id": first.id,
          },
        });
        createTestAuthContext(
          em,
          withAuthTestFeatures({ workspace: { enabled: true } }),
        ).update({ member: second });
        expect(em.setSessionContext).toHaveBeenLastCalledWith({
          role: "authenticated",
          variables: {
            "app.auth.user.id": user.id,
            "app.auth.workspace.id": workspace.id,
            "app.selected.workspace.id": workspace.id,
            "app.auth.workspace_member.id": second.id,
          },
        });
        second.status = "DISABLED";
        createTestAuthContext(
          em,
          withAuthTestFeatures({ workspace: { enabled: true } }),
        ).clearMember();
        expect(em.setSessionContext).toHaveBeenLastCalledWith({
          role: "authenticated",
          variables: {
            "app.auth.user.id": user.id,
            "app.auth.workspace.id": "",
            "app.selected.workspace.id": workspace.id,
            "app.auth.workspace_member.id": "",
          },
        });
        createTestAuthContext(em, {}).clear();
        expect(em.setSessionContext).toHaveBeenLastCalledWith({
          role: "anonymous",
          variables: {
            "app.auth.user.id": "",
            "app.auth.workspace.id": "",
            "app.selected.workspace.id": workspace.id,
            "app.auth.workspace_member.id": "",
          },
        });
      },
      { type: "test" },
    );
  });
  it("shares one immutable permission snapshot between abilities and delegation until publication", async () => {
    const options: AuthModuleOptions = { workspace: { enabled: true } };

    const roles = vi.fn(() => ["admin"]);
    const user = Object.assign(persistedEntity(new User()), {
      id: "user",
      permissions: [],
    });
    Object.defineProperty(user, "roles", { get: roles });
    const workspace = persistedEntity(new Workspace());
    const member = Object.assign(persistedEntity(new WorkspaceMember()), {
      id: "member",
      roles: ["owner"],
      status: "ACTIVE",
      user,
      workspace,
    });
    const apiKey = Object.assign(persistedEntity(new ApiKey()), {
      id: "key",
      owner: ref(User, user),
      revokedAt: null,
      permissions: ["user:read", "workspace:delete"],
    });
    await RequestContext.run(
      () => {
        stageIdentity({
          user,
          member,
          workspace,
          apiKey: omitCredentials(apiKey, ["key"]),
        });
        createTestAuthContext(
          undefined,
          withAuthTestFeatures(options),
        ).refresh();
        const first = resolveRequestPermissions(withAuthTestFeatures(options));
        expect(
          resolveRequestPermissions(withAuthTestFeatures(options)).apiKey,
        ).toBe(first.apiKey);
        expect(Object.isFrozen(first.apiKey)).toBe(true);
        expect(Object.isFrozen(first.user)).toBe(true);
        expect(can("read", User)).toBe(true);
        expect(can("delete", User)).toBe(false);
        expect(
          canGrantPermissions(withAuthTestFeatures(options), "user", [
            "user:read",
          ]),
        ).toBe(true);
        expect(
          canGrantPermissions(withAuthTestFeatures(options), "user", [
            "user:delete",
          ]),
        ).toBe(false);
        expect(
          canGrantPermissions(withAuthTestFeatures(options), "workspace", [
            "workspace:delete",
          ]),
        ).toBe(true);
        expect(RequestContext.get(AuthAbility)).toBeInstanceOf(AuthAbility);
        expect(resolveRequestPermissions(withAuthTestFeatures(options))).toBe(
          first,
        );
        expect(roles).toHaveBeenCalledOnce();
        roles.mockReturnValue(["user"]);
        // Pending writes do not publish a new authorization state.
        expect(
          canGrantPermissions(withAuthTestFeatures(options), "user", [
            "user:read",
          ]),
        ).toBe(true);
        createTestAuthContext(manager(), withAuthTestFeatures(options)).update({
          user: user,
        });
        expect(roles).toHaveBeenCalledTimes(2);
        expect(
          resolveRequestPermissions(withAuthTestFeatures(options)),
        ).not.toBe(first);
        expect(can("read", User)).toBe(false);
        expect(
          canGrantPermissions(withAuthTestFeatures(options), "user", [
            "user:read",
          ]),
        ).toBe(false);
        apiKey.permissions = [];
        expect(
          resolveRequestPermissions(withAuthTestFeatures(options)).apiKey,
        ).toEqual(["user:read", "workspace:delete"]);
        createTestAuthContext(manager(), withAuthTestFeatures(options)).update({
          apiKey: omitCredentials(apiKey, ["key"]),
        });
        expect(
          resolveRequestPermissions(withAuthTestFeatures(options)).apiKey,
        ).toBeNull();
        expect(
          canGrantPermissions(withAuthTestFeatures(options), "workspace", [
            "workspace:delete",
          ]),
        ).toBe(true);
        expect(() => {
          assertApiKeyPermissionCeiling(options, ["workspace:delete"]);
        }).not.toThrow();
      },
      { type: "test" },
    );
  });
  it("isolates child-context snapshots from the parent identity", async () => {
    const options = { workspace: { enabled: true } };
    const user = Object.assign(persistedEntity(new User()), {
      roles: ["admin"],
    });
    await RequestContext.run(
      async () => {
        stageIdentity({ user });
        const parent = resolveRequestPermissions(withAuthTestFeatures(options));
        await RequestContext.run(() => {
          stageIdentity({
            apiKey: Object.assign(persistedEntity(new ApiKey()), {
              user,
              permissions: [],
            }),
          });
          expect(
            resolveRequestPermissions(withAuthTestFeatures(options)).user,
          ).toEqual(parent.user);
        });
        expect(resolveRequestPermissions(withAuthTestFeatures(options))).toBe(
          parent,
        );
        expect(parent.user).toContain("user:delete");
      },
      { type: "test" },
    );
  });
  it.each(["ability", "database"] as const)(
    "revokes identity and both abilities when %s publication fails",
    async (failure) => {
      const em = manager();
      const options: AuthModuleOptions = {
        buildAbility: () => {
          if (failure === "ability") {
            throw new Error("Ability failed");
          }
        },

        workspace: { enabled: true },
      };
      if (failure === "database") {
        vi.mocked(em.setSessionContext).mockImplementationOnce(() => {
          throw new Error("Database failed");
        });
      }
      await RequestContext.run(
        () => {
          stageIdentity({
            user: Object.assign(persistedEntity(new User()), { id: "old" }),
            member: persistedEntity(new WorkspaceMember()),
            workspace: persistedEntity(new Workspace()),
            session: persistedEntity(new Session()),
          });
          expect(() => {
            createTestAuthContext(em, withAuthTestFeatures(options)).update({
              user: Object.assign(persistedEntity(new User()), { id: "new" }),
            });
          }).toThrow();
          expect(RequestContext.get(User)).toBeUndefined();
          expect(RequestContext.get(Session)).toBeUndefined();
          expect(RequestContext.get(WorkspaceMember)).toBeUndefined();
          expect(
            RequestContext.get<Workspace>(SELECTED_WORKSPACE),
          ).toBeInstanceOf(Workspace);
          expect(RequestContext.get(ApiKey)).toBeUndefined();
          expect(RequestContext.get(AuthAbility)).toBeUndefined();
          expect(
            resolveRequestPermissions(withAuthTestFeatures(options)),
          ).toEqual({
            user: [],
            workspace: [],
            apiKey: null,
          });
          expect(em.setSessionContext).toHaveBeenLastCalledWith({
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
    },
  );
  it("does not leave a partially prepared ability after a builder fails", async () => {
    const options: AuthModuleOptions = {
      buildAbility: () => {
        throw new Error("Failed");
      },

      workspace: { enabled: true },
    };
    await RequestContext.run(
      () => {
        stageIdentity({
          user: Object.assign(persistedEntity(new User()), {
            roles: ["admin"],
          }),
          workspace: persistedEntity(new Workspace()),
          member: persistedEntity(new WorkspaceMember()),
        });
        expect(() => {
          createTestAuthContext(
            undefined,
            withAuthTestFeatures(options),
          ).refresh();
        }).toThrow("Failed");
        expect(() => can("delete", User)).toThrow(ForbiddenException);
        expect(() => can("read", Workspace)).toThrow(ForbiddenException);
      },
      { type: "test" },
    );
  });
  it.each(["user", "workspace_member"] as const)(
    "clears workspace scope with the correct credential lifetime for %s",
    async (ownerType) => {
      const em = manager();
      const options = { workspace: { enabled: true } };
      await RequestContext.run(
        () => {
          const user =
            ownerType === "user"
              ? Object.assign(persistedEntity(new User()), {
                  roles: ["admin"],
                })
              : null;
          const member =
            ownerType === "user"
              ? Object.assign(persistedEntity(new WorkspaceMember()), {
                  roles: ["owner"],
                })
              : null;
          const key = Object.assign(persistedEntity(new ApiKey()), {
            ...(user
              ? { user }
              : { member: persistedEntity(new WorkspaceMember()) }),
            permissions: ["user:read", "workspace:delete"],
          });
          stageIdentity({
            apiKey: key,
            user,
            member,
            workspace: persistedEntity(new Workspace()),
          });
          createTestAuthContext(
            undefined,
            withAuthTestFeatures(options),
          ).refresh();
          createTestAuthContext(
            em,
            withAuthTestFeatures({ workspace: { enabled: true } }),
          ).clearWorkspace();
          expect(
            resolveRequestPermissions(withAuthTestFeatures(options)).workspace,
          ).toEqual([]);
          if (ownerType === "user") {
            expect(
              RequestContext.get(AuthAbility)?.can("delete", Workspace),
            ).toBe(false);
          } else {
            expect(RequestContext.get(AuthAbility)).toBeUndefined();
          }
          expect(RequestContext.get(ApiKey)).toBe(
            ownerType === "user" ? key : undefined,
          );
          if (ownerType === "user") {
            expect(can("read", User)).toBe(true);
          } else {
            expect(() => can("read", User)).toThrow(ForbiddenException);
          }
        },
        { type: "test" },
      );
    },
  );
  it("does not stage authorization outside an active request", () => {
    const em = manager();
    stageIdentity({ user: persistedEntity(new User()) });
    expect(RequestContext.isActive()).toBe(false);
    createTestAuthContext(
      undefined,
      withAuthTestFeatures({ workspace: { enabled: true } }),
    ).refresh();
    createTestAuthContext(
      em,
      withAuthTestFeatures({ workspace: { enabled: true } }),
    ).update({ user: persistedEntity(new User()) });
    createTestAuthContext(
      em,
      withAuthTestFeatures({ workspace: { enabled: true } }),
    ).update({ user: persistedEntity(new User()) });
    createTestAuthContext(
      em,
      withAuthTestFeatures({ workspace: { enabled: true } }),
    ).clearWorkspace();
    expect(em.setSessionContext).not.toHaveBeenCalled();
    expect(
      resolveRequestPermissions(
        withAuthTestFeatures({ workspace: { enabled: true } }),
      ),
    ).toEqual({
      user: [],
      workspace: [],
      apiKey: null,
    });
  });
  it("clears workspace and member consistently when workspace feature is disabled", async () => {
    const em = manager();
    const user = Object.assign(persistedEntity(new User()), {
      roles: ["admin"],
    });
    const workspace = persistedEntity(new Workspace());
    const member = Object.assign(persistedEntity(new WorkspaceMember()), {
      user,
      workspace,
      status: "ACTIVE",
      roles: ["owner"],
    });
    await RequestContext.run(
      () => {
        stageIdentity({ user, workspace, member });
        createTestAuthContext(
          em,
          withAuthTestFeatures({ workspace: { enabled: false } }),
        ).initialize({});
        expect(RequestContext.get(WorkspaceMember)).toBeUndefined();
        expect(RequestContext.get(Workspace)).toBeUndefined();
        expect(em.setSessionContext).toHaveBeenLastCalledWith({
          role: "authenticated",
          variables: {
            "app.auth.user.id": user.id,
            "app.auth.workspace.id": "",
            "app.selected.workspace.id": workspace.id,
            "app.auth.workspace_member.id": "",
          },
        });
      },
      { type: "test" },
    );
  });
});

describe("post-commit authorization", () => {
  describe("post-commit request authorization", () => {
    it.each([false, true])(
      "retains API-key ceilings and fails closed if the custom builder throws (failure=%s)",
      async (failure) => {
        const options: AuthModuleOptions = {
          buildAbility: () => {
            if (failure) {
              throw new Error("Invalid ability configuration");
            }
          },

          user: {
            roles: { admin: ["user:read", "user:delete"] },
          },
          workspace: {
            enabled: true,
            roles: { owner: ["workspace:read", "workspace:delete"] },
          },
        };
        await RequestContext.run(
          () => {
            RequestContext.set(
              User,
              Object.assign(persistedEntity(new User()), { roles: ["admin"] }),
            );
            RequestContext.set(
              WorkspaceMember,
              Object.assign(persistedEntity(new WorkspaceMember()), {
                roles: ["owner"],
                status: "ACTIVE",
              }),
            );
            RequestContext.set(
              SELECTED_WORKSPACE,
              persistedEntity(new Workspace()),
            );
            Object.assign(requireWorkspaceMember(), {
              user: RequestContext.get(User),
              workspace: RequestContext.get<Workspace | null>(
                SELECTED_WORKSPACE,
              ),
            });
            RequestContext.set<ApiKeyObject | null>(
              ApiKey,
              Object.assign(new UserApiKey(persistedEntity(new ApiKey())), {
                permissions: ["user:read", "workspace:read"],
              }),
            );
            RequestContext.set(
              AuthAbility,
              new AuthAbility([
                { action: "delete", subject: User },
                { action: "delete", subject: Workspace },
              ]),
            );
            const refresh = () => {
              createTestAuthContext(
                undefined,
                withAuthTestFeatures(options),
              ).refresh();
            };
            if (failure) {
              expect(refresh).toThrow("Invalid ability configuration");
              expect(RequestContext.get(AuthAbility)).toBeUndefined();
            } else {
              refresh();
              expect(RequestContext.get(AuthAbility)?.can("delete", User)).toBe(
                false,
              );
              expect(
                RequestContext.get(AuthAbility)?.can("delete", Workspace),
              ).toBe(false);
              expect(RequestContext.get(AuthAbility)?.can("read", User)).toBe(
                true,
              );
              expect(
                RequestContext.get(AuthAbility)?.can("read", Workspace),
              ).toBe(true);
            }
          },
          { type: "test" },
        );
      },
    );
  });
  /**
   * Returns member stored in the current test context.
   * @returns WorkspaceMember stored in the current test context.
   */
  function requireWorkspaceMember(): WorkspaceMember {
    const member = RequestContext.get(WorkspaceMember);
    assert(member);
    return member;
  }
});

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
          const apiKey = Object.assign(persistedEntity(new ApiKey()), {
            member: ref(WorkspaceMember, current.member),
            permissions: ["workspace-member:read", "workspace-member:write"],
          });
          stageIdentity({ ...current, apiKey });
          expect(
            buildRequestAbility(
              withAuthTestFeatures({ workspace: { enabled: true } }),
            ).can("read", current.member),
          ).toBe(true);
          expect(
            buildRequestAbility(
              withAuthTestFeatures({ workspace: { enabled: true } }),
            ).can("write", current.member),
          ).toBe(false);
          current.member.permissions = [];
          stageIdentity({ member: current.member });
          expect(
            buildRequestAbility(
              withAuthTestFeatures({ workspace: { enabled: true } }),
            ).can("read", current.member),
          ).toBe(false);
          current.member.status = "DISABLED";
          stageIdentity({ member: current.member });
          expect(
            buildRequestAbility(
              withAuthTestFeatures({ workspace: { enabled: true } }),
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
              user: { permissions: ["report:read"] },
              workspace: { enabled: true, permissions: ["report:read"] },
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
            withAuthTestFeatures({ workspace: { enabled: true } }),
          ).refresh();
          const second = identity();
          second.member.user = ref(User, first.user);
          const em = {
            getSessionContext: vi.fn(() => ({})),
            setSessionContext: vi.fn(),
          };
          createTestAuthContext(
            em,
            withAuthTestFeatures({ workspace: { enabled: true } }),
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
            workspace: { enabled: true },
            buildAbility: configure,
          });
          const authContextManager = createTestAuthContext(undefined, options);
          authContextManager.refresh();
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
            withAuthTestFeatures({ workspace: { enabled: true } }),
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
                workspace: { enabled: true },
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
                user: { permissions: ["report:read"] },
                workspace: { enabled: true, permissions: ["report:read"] },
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
            const apiKey = Object.assign(persistedEntity(new ApiKey()), {
              permissions: ["workspace-member:read"],
              ...(Entity === UserApiKey
                ? { user: ref(User, current.user) }
                : { member: ref(WorkspaceMember, current.member) }),
            });
            stageIdentity({ ...current, apiKey });
            const configure = vi.fn();
            const ability = buildRequestAbility(
              withAuthTestFeatures({
                workspace: { enabled: true },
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
            workspace: { enabled: true, permissions: ["report:read"] },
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
          const em = { getSessionContext: vi.fn(), setSessionContext: vi.fn() };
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
