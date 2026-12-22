import { ref } from "@mikro-orm/core";
import { RequestContext } from "@nest-boot/request-context";
import { ForbiddenException } from "@nestjs/common";
import { assert } from "vitest";

import {
  createTestAuthContext,
  createTestSessionManager,
  stageIdentity,
} from "../../../test/fixtures/auth-context.fixture.js";
import { withAuthTestFeatures } from "../../../test/fixtures/enabled-auth-features.fixture.js";
import { persistedEntity } from "../../../test/fixtures/persisted-entity.fixture.js";
import { ApiKey } from "../../api-key/entities/api-key.entity.js";
import { SystemAccount } from "../../api-key/entities/system-account.entity.js";
import { SystemApiKey } from "../../api-key/entities/system-api-key.entity.js";
import { UserApiKey } from "../../api-key/entities/user-api-key.entity.js";
import type { ApiKeyRecord } from "../../api-key/types/api-key-record.type.js";
import { toApiKeyRecord } from "../../api-key/utils/to-api-key-record.util.js";
import { AuthAbility } from "../../common/auth.ability.js";
import { assertApiKeyPermissionCeiling } from "../../common/utils/assert-api-key-permission-ceiling.util.js";
import { can } from "../../common/utils/can.util.js";
import { canGrantPermissions } from "../../common/utils/can-grant-permissions.util.js";
import { omitCredentials } from "../../common/utils/omit-credentials.util.js";
import { resolveRequestPermissions } from "../../common/utils/resolve-request-permissions.util.js";
import { Workspace } from "../../workspace/entities/workspace.entity.js";
import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import { SELECTED_WORKSPACE } from "../constants/auth.constants.js";
import { Session } from "../entities/session.entity.js";
import { User } from "../entities/user.entity.js";
import type { AuthModuleOptions } from "../interfaces/auth-module-options.interface.js";

describe("request permission snapshots", () => {
  it("shares one immutable permission snapshot between abilities and delegation until publication", async () => {
    const options = withAuthTestFeatures({
      features: { workspace: { enabled: true } },
    });
    const context = createTestAuthContext(createTestSessionManager(), options);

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
      permissions: ["admin.user:read", "workspace:delete"],
    });
    await RequestContext.run(
      () => {
        stageIdentity({
          user,
          member,
          workspace,
          apiKey: omitCredentials(apiKey, ["key"]),
        });
        context.refresh();
        const first = resolveRequestPermissions(options);
        expect(resolveRequestPermissions(options).apiKey).toBe(first.apiKey);
        expect(Object.isFrozen(first.apiKey)).toBe(true);
        expect(Object.isFrozen(first.user)).toBe(true);
        expect(can("read", User)).toBe(true);
        expect(can("delete", User)).toBe(false);
        expect(canGrantPermissions(options, "user", ["admin.user:read"])).toBe(
          true,
        );
        expect(
          canGrantPermissions(options, "user", ["admin.user:delete"]),
        ).toBe(false);
        expect(
          canGrantPermissions(options, "workspace", ["workspace:delete"]),
        ).toBe(true);
        expect(RequestContext.get(AuthAbility)).toBeInstanceOf(AuthAbility);
        expect(resolveRequestPermissions(options)).toBe(first);
        expect(roles).toHaveBeenCalledOnce();
        roles.mockReturnValue(["user"]);
        // Pending writes do not publish a new authorization state.
        expect(canGrantPermissions(options, "user", ["admin.user:read"])).toBe(
          true,
        );
        context.refresh();
        expect(roles).toHaveBeenCalledTimes(2);
        expect(resolveRequestPermissions(options)).not.toBe(first);
        expect(can("read", User)).toBe(false);
        expect(canGrantPermissions(options, "user", ["admin.user:read"])).toBe(
          false,
        );
        apiKey.permissions = [];
        expect(resolveRequestPermissions(options).apiKey).toEqual([
          "admin.user:read",
          "workspace:delete",
        ]);
        context.update({
          apiKey: omitCredentials(apiKey, ["key"]),
        });
        expect(resolveRequestPermissions(options).apiKey).toBeNull();
        expect(
          canGrantPermissions(options, "workspace", ["workspace:delete"]),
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
        expect(parent.user).toContain("admin.user:delete");
      },
      { type: "test" },
    );
  });
  it.each(["ability", "database"] as const)(
    "revokes identity and both abilities when %s publication fails",
    async (failure) => {
      const em = createTestSessionManager();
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
              roles: { admin: ["admin.user:read", "admin.user:delete"] },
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
                permissions: ["admin.user:read", "workspace:read"],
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

describe("identity updates", () => {
  it("switches database roles even when a system key changes no session variables", async () => {
    const em = createTestSessionManager();
    const context = createTestAuthContext(em, withAuthTestFeatures());
    const account = persistedEntity(new SystemAccount());
    const apiKey = toApiKeyRecord(
      Object.assign(persistedEntity(new SystemApiKey()), {
        systemAccount: { id: account.id, unwrap: () => account },
        permissions: [],
      }),
    );

    await RequestContext.run(
      () => {
        context.initialize({});
        const anonymous = em.getSessionContext();
        expect(anonymous?.role).toBe("anonymous");
        context.update({ apiKey });
        expect(em.getSessionContext()).toEqual({
          ...anonymous,
          role: "authenticated",
        });
        context.update({ apiKey: null });
        expect(em.getSessionContext()).toEqual(anonymous);
      },
      { type: "test" },
    );
  });

  it("preserves omitted identity fields and revokes explicit nulls before rebuilding abilities", async () => {
    const em = createTestSessionManager();
    const context = createTestAuthContext(
      em,
      withAuthTestFeatures({
        features: { workspace: { enabled: true } },
        buildAbility: () => {
          expect(RequestContext.get(AuthAbility)).toBeUndefined();
        },
      }),
    );
    const user = Object.assign(persistedEntity(new User()), {
      roles: ["admin"],
    });
    const session = persistedEntity(new Session());
    const workspace = persistedEntity(new Workspace());
    const member = Object.assign(persistedEntity(new WorkspaceMember()), {
      user: ref(User, user),
      workspace: ref(Workspace, workspace),
      roles: ["owner"],
    });

    await RequestContext.run(
      () => {
        context.initialize({
          user,
          session,
          selectedWorkspace: workspace,
          member,
        });
        context.update({ user });
        expect(RequestContext.get(Session)).toBe(session);
        expect(RequestContext.get(WorkspaceMember)).toBe(member);
        expect(RequestContext.get(SELECTED_WORKSPACE)).toBe(workspace);
        expect(can("delete", workspace)).toBe(true);
        expect(em.setSessionContext).toHaveBeenCalledOnce();

        context.update({ user: null, session: null, selectedWorkspace: null });
        expect(RequestContext.get(User)).toBeUndefined();
        expect(RequestContext.get(Session)).toBeUndefined();
        expect(RequestContext.get(SELECTED_WORKSPACE)).toBeUndefined();
        expect(RequestContext.get(WorkspaceMember)).toBeUndefined();
        expect(RequestContext.get(Workspace)).toBeUndefined();
        expect(can("delete", workspace)).toBe(false);
        expect(can("read", User)).toBe(false);
        expect(em.getSessionContext()).toEqual({
          role: "anonymous",
          variables: {
            "app.auth.user.id": "",
            "app.auth.workspace.id": "",
            "app.auth.workspace_member.id": "",
            "app.selected.workspace.id": "",
          },
        });
      },
      { type: "test" },
    );
  });
});

it("keeps a child request's validated membership consistent with its ability when the parent changes", async () => {
  const context = createTestAuthContext(
    createTestSessionManager(),
    withAuthTestFeatures({ features: { workspace: { enabled: true } } }),
  );
  const user = persistedEntity(new User());
  const workspace = persistedEntity(new Workspace());
  const member = Object.assign(persistedEntity(new WorkspaceMember()), {
    user: ref(User, user),
    workspace: ref(Workspace, workspace),
    roles: ["owner"],
  });
  await RequestContext.run(
    async (parent) => {
      context.initialize({ user, member, selectedWorkspace: workspace });
      await RequestContext.run(() => {
        context.refresh();
        parent.delete(WorkspaceMember);
        expect(RequestContext.get(WorkspaceMember)).toBe(member);
        expect(can("delete", workspace)).toBe(true);
      });
      expect(RequestContext.get(WorkspaceMember)).toBeUndefined();
    },
    { type: "test" },
  );
});
