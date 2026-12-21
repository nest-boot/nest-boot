import { EntityManager, ref, type SessionContext } from "@mikro-orm/core";
import { RequestContext } from "@nest-boot/request-context";
import { ForbiddenException } from "@nestjs/common";
import { assert } from "vitest";

import {
  createTestAuthContext,
  stageIdentity,
} from "../../../test/fixtures/auth-context.fixture.js";
import { withAuthTestFeatures } from "../../../test/fixtures/enabled-auth-features.fixture.js";
import { persistedEntity } from "../../../test/fixtures/persisted-entity.fixture.js";
import { ApiKey } from "../../api-key/entities/api-key.entity.js";
import { UserApiKey } from "../../api-key/entities/user-api-key.entity.js";
import { WorkspaceApiKey } from "../../api-key/entities/workspace-api-key.entity.js";
import type { ApiKeyRecord } from "../../api-key/types/api-key-record.type.js";
import { AuthAbility } from "../../common/auth.ability.js";
import { assertApiKeyPermissionCeiling } from "../../common/utils/assert-api-key-permission-ceiling.util.js";
import { can } from "../../common/utils/can.util.js";
import { canGrantPermissions } from "../../common/utils/can-grant-permissions.util.js";
import { getCurrentAccessCredential } from "../../common/utils/get-current-access-credential.util.js";
import { omitCredentials } from "../../common/utils/omit-credentials.util.js";
import { resolveRequestPermissions } from "../../common/utils/resolve-request-permissions.util.js";
import { Workspace } from "../../workspace/entities/workspace.entity.js";
import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import { SELECTED_WORKSPACE } from "../constants/auth.constants.js";
import { Session } from "../entities/session.entity.js";
import { User } from "../entities/user.entity.js";
import type { AuthModuleOptions } from "../interfaces/auth-module-options.interface.js";

/**
 * Returns entity manager mock that tracks the active session context.
 * @returns Entity manager mock that tracks the active session context.
 */
function manager() {
  let context: SessionContext = { role: "authenticated" };
  return {
    getSessionContext: vi.fn(() => context),
    clear: vi.fn(),
    setSessionContext: vi.fn((scope: SessionContext) => {
      context = {
        role: scope.role ?? context.role,
        variables: { ...context.variables, ...scope.variables },
      };
    }),
  } as unknown as EntityManager;
}

describe("AuthContextService", () => {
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
        const options = { features: { workspace: { enabled: true } } };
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
              ? Object.assign(persistedEntity(new UserApiKey()), {
                  user,
                  permissions: [],
                })
              : Object.assign(persistedEntity(new WorkspaceApiKey()), {
                  member,
                  permissions: [],
                });
        if (state === "wrong-workspace") {
          Object.assign(member, {
            workspace: persistedEntity(new Workspace()),
          });
        }
        if (state === "wrong-owner") {
          if (apiKey instanceof WorkspaceApiKey) {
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
        const options = { features: { workspace: { enabled: true } } };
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
            features: {
              workspace: { enabled: true },
              user: { permissions: ["post:read"] },
            },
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
          withAuthTestFeatures({ features: { workspace: { enabled: true } } }),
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
          withAuthTestFeatures({ features: { workspace: { enabled: true } } }),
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
          withAuthTestFeatures({ features: { workspace: { enabled: true } } }),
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
    const options: AuthModuleOptions = {
      features: { workspace: { enabled: true } },
    };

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
    const apiKey = Object.assign(persistedEntity(new UserApiKey()), {
      id: "key",
      user: ref(User, user),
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
    const options = { features: { workspace: { enabled: true } } };
    const user = Object.assign(persistedEntity(new User()), {
      roles: ["admin"],
    });
    await RequestContext.run(
      async () => {
        stageIdentity({ user });
        const parent = resolveRequestPermissions(withAuthTestFeatures(options));
        await RequestContext.run(() => {
          stageIdentity({
            apiKey: Object.assign(persistedEntity(new UserApiKey()), {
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
        features: { workspace: { enabled: true } },
        buildAbility: () => {
          if (failure === "ability") {
            throw new Error("Ability failed");
          }
        },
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
      features: { workspace: { enabled: true } },
      buildAbility: () => {
        throw new Error("Failed");
      },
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
  describe.each(["session", "user", "workspace", "oauth"] as const)(
    "%s credential lifetime",
    (scope) => {
      it.each(["clearMember", "clearWorkspace"] as const)(
        "drops only the appropriate identity and database scope on %s",
        async (operation) => {
          const em = manager();
          const options = withAuthTestFeatures({
            features: { workspace: { enabled: true } },
          });
          const context = createTestAuthContext(em, options);
          const user = Object.assign(persistedEntity(new User()), {
            roles: ["admin"],
          });
          const workspace = persistedEntity(new Workspace());
          const member = Object.assign(persistedEntity(new WorkspaceMember()), {
            user: ref(User, user),
            workspace: ref(Workspace, workspace),
            roles: ["owner"],
          });
          const session =
            scope === "session" ? persistedEntity(new Session()) : null;
          const apiKey =
            scope === "user"
              ? Object.assign(persistedEntity(new UserApiKey()), {
                  user: ref(User, user),
                })
              : scope === "workspace"
                ? Object.assign(persistedEntity(new WorkspaceApiKey()), {
                    member: ref(WorkspaceMember, member),
                  })
                : null;
          const oauthGrant =
            scope === "oauth"
              ? {
                  clientId: "client",
                  memberId: member.id,
                  permissions: ["workspace:delete"],
                }
              : null;
          const memberBound = scope === "workspace" || scope === "oauth";
          await RequestContext.run(
            () => {
              context.initialize({
                user,
                member,
                selectedWorkspace: workspace,
                apiKey,
                session,
                oauthGrant,
              });
              expect(can("delete", workspace)).toBe(true);
              expect(can("read", User)).toBe(!memberBound);
              expect(RequestContext.get(WorkspaceMember)).toBe(member);
              expect(RequestContext.get(Workspace)).toBe(workspace);
              expect(getCurrentAccessCredential()).toEqual(
                oauthGrant ?? apiKey,
              );
              context[operation]();
              expect(RequestContext.get(WorkspaceMember)).toBeUndefined();
              expect(RequestContext.get(Workspace)).toBeUndefined();
              expect(RequestContext.get(SELECTED_WORKSPACE)).toBe(
                operation === "clearWorkspace" ? undefined : workspace,
              );
              expect(RequestContext.get(User)).toBe(
                memberBound ? undefined : user,
              );
              expect(RequestContext.get(Session)).toBe(session ?? undefined);
              expect(getCurrentAccessCredential()).toBe(
                memberBound ? null : apiKey,
              );
              expect(resolveRequestPermissions(options).workspace).toEqual([]);
              if (memberBound) {
                expect(RequestContext.get(AuthAbility)).toBeUndefined();
              } else {
                expect(can("delete", workspace)).toBe(false);
                expect(can("read", User)).toBe(true);
              }
              expect(em.getSessionContext()).toEqual({
                role: memberBound ? "anonymous" : "authenticated",
                variables: {
                  "app.auth.user.id": memberBound ? "" : user.id,
                  "app.auth.workspace.id": "",
                  "app.auth.workspace_member.id": "",
                  "app.selected.workspace.id":
                    operation === "clearWorkspace" ? "" : workspace.id,
                },
              });
            },
            { type: "test" },
          );
        },
      );
    },
  );

  it.each(["apiKey", "session"] as const)(
    "replaces OAuth permissions when adopting a %s",
    async (method) => {
      const context = createTestAuthContext(manager());
      const grant = {
        clientId: "client",
        memberId: "member",
        permissions: ["workspace:read"],
      };
      await RequestContext.run(
        () => {
          context.initialize({ oauthGrant: grant });
          grant.permissions.push("workspace:delete");
          context.update({ selectedWorkspace: null });
          expect(getCurrentAccessCredential()).toEqual({
            ...grant,
            permissions: ["workspace:read"],
          });
          if (method === "apiKey") {
            const apiKey = persistedEntity(new UserApiKey());
            context.update({ apiKey });
            expect(getCurrentAccessCredential()).toBe(apiKey);
          } else {
            const session = persistedEntity(new Session());
            context.update({ session });
            expect(getCurrentAccessCredential()).toBeNull();
            expect(RequestContext.get(Session)).toBe(session);
          }
        },
        { type: "test" },
      );
    },
  );

  it("does not stage authorization outside an active request", () => {
    const em = manager();
    const options = withAuthTestFeatures({
      features: { workspace: { enabled: true } },
    });
    const context = createTestAuthContext(em, options);
    expect(RequestContext.isActive()).toBe(false);
    context.initialize({ user: persistedEntity(new User()) });
    context.refresh();
    context.update({ user: persistedEntity(new User()) });
    context.clearWorkspace();
    context.clear();
    expect(em.setSessionContext).not.toHaveBeenCalled();
    expect(resolveRequestPermissions(options)).toEqual({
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
          withAuthTestFeatures({ features: { workspace: { enabled: false } } }),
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
          features: {
            workspace: {
              enabled: true,
              roles: { owner: ["workspace:read", "workspace:delete"] },
            },
            user: {
              roles: { admin: ["user:read", "user:delete"] },
            },
          },
          buildAbility: () => {
            if (failure) {
              throw new Error("Invalid ability configuration");
            }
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
            RequestContext.set<ApiKeyRecord | null>(
              ApiKey,
              Object.assign(persistedEntity(new UserApiKey()), {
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
