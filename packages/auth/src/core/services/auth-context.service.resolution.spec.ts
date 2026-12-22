import { createMongoAbility, subject } from "@casl/ability";
import { ref } from "@mikro-orm/core";
import { RequestContext } from "@nest-boot/request-context";
import { assert } from "vitest";

import {
  createTestAuthContext,
  stageIdentity,
} from "../../../test/fixtures/auth-context.fixture.js";
import { withAuthTestFeatures } from "../../../test/fixtures/enabled-auth-features.fixture.js";
import { persistedEntity } from "../../../test/fixtures/persisted-entity.fixture.js";
import { UserApiKey } from "../../api-key/entities/user-api-key.entity.js";
import { WorkspaceApiKey } from "../../api-key/entities/workspace-api-key.entity.js";
import { AuthAbility } from "../../common/auth.ability.js";
import { serializeAbilityRules } from "../../common/utils/serialize-ability-rules.util.js";
import { Workspace } from "../../workspace/entities/workspace.entity.js";
import { WorkspaceInvitation } from "../../workspace/entities/workspace-invitation.entity.js";
import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import { SELECTED_WORKSPACE } from "../constants/auth.constants.js";
import { User } from "../entities/user.entity.js";
import type { AuthModuleOptions } from "../interfaces/auth-module-options.interface.js";
import { buildRequestAbility } from "../utils/build-request-ability.util.js";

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
          const apiKey = Object.assign(persistedEntity(new WorkspaceApiKey()), {
            member: ref(WorkspaceMember, current.member),
            permissions: ["workspace-member:read", "workspace-member:write"],
          });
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
            "admin.user:read",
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

    it.each(["user", "admin"])(
      "keeps workspace conditions on entities and serialized client subjects for %s",
      async (role) => {
        await RequestContext.run(
          () => {
            const current = identity();
            current.user.roles = [role];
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
                ...(Entity === WorkspaceMember
                  ? { type: "USER" as const }
                  : {}),
                workspace: ref(Workspace, current.workspace),
                member: ref(WorkspaceMember, current.member),
              });
              const other = Object.assign(new Entity(), {
                ...(Entity === WorkspaceMember
                  ? { type: "USER" as const }
                  : {}),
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
            const otherWorkspace = persistedEntity(new Workspace());
            expect(ability.can("update", otherWorkspace)).toBe(
              role === "admin",
            );
            expect(
              restored.can(
                "update",
                subject("Workspace", { id: otherWorkspace.id }),
              ),
            ).toBe(role === "admin");
          },
          { type: "test" },
        );
      },
    );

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
            const apiKey = Object.assign(persistedEntity(new Entity()), {
              permissions: ["workspace-member:read"],
              ...(Entity === UserApiKey
                ? { user: ref(User, current.user) }
                : { member: ref(WorkspaceMember, current.member) }),
            });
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
