import { EntityManager, MikroORM } from "@mikro-orm/core";
import { RequestContext } from "@nest-boot/request-context";
import { ModuleRef } from "@nestjs/core";
import type { TestingModule } from "@nestjs/testing";

import { ApiKey } from "../../src/api-key/entities/api-key.entity.js";
import { SystemAccount } from "../../src/api-key/entities/system-account.entity.js";
import { SystemApiKey } from "../../src/api-key/entities/system-api-key.entity.js";
import { WorkspaceApiKey } from "../../src/api-key/entities/workspace-api-key.entity.js";
import { SystemApiKeyService } from "../../src/api-key/services/system-api-key.service.js";
import { WorkspaceApiKeyService } from "../../src/api-key/services/workspace-api-key.service.js";
import { Session } from "../../src/core/entities/session.entity.js";
import { User } from "../../src/core/entities/user.entity.js";
import type { AuthModuleOptions } from "../../src/core/interfaces/auth-module-options.interface.js";
import { AuthContextService } from "../../src/core/services/auth-context.service.js";
import { Workspace } from "../../src/workspace/entities/workspace.entity.js";
import { WorkspaceMember } from "../../src/workspace/entities/workspace-member.entity.js";
import {
  type AuthRlsFixture,
  createAuthRlsFixture,
} from "../fixtures/auth-rls.fixture.js";
import { withAuthTestFeatures } from "../fixtures/enabled-auth-features.fixture.js";

const baseOptions = withAuthTestFeatures({
  features: { workspace: { enabled: true } },
});

describe("atomic API key and service-account creation", () => {
  let fixture: AuthRlsFixture;
  let user: User;
  let workspace: Workspace;
  let member: WorkspaceMember;

  beforeAll(async () => {
    fixture = await createAuthRlsFixture({
      authOptions: baseOptions,
      seedBoundaryWorkspace: false,
    });
    const em = fixture.orm.em.fork();
    user = em.create(User, {
      name: "Administrator",
      email: "atomic@example.test",
      roles: ["admin"],
      emailVerified: true,
    });
    workspace = em.create(Workspace, {
      name: "Atomic workspace",
      slug: "atomic-workspace",
    });
    member = em.create(WorkspaceMember, {
      name: "Owner",
      user,
      workspace,
      roles: ["owner"],
      status: "ACTIVE",
    });
    await em.persist([user, workspace, member]).flush();
  });

  afterAll(async () => {
    await fixture?.close();
  });

  /**
   * Executes DI-resolved domain services within an authenticated request context.
   * @param activeModule - Compiled Nest testing module supplying the services.
   * @param run - Creation or rollback operation to verify.
   * @returns Result of the domain operation.
   */
  async function executeInModule<T>(
    activeModule: TestingModule,
    run: (services: {
      system: SystemApiKeyService;
      workspace: WorkspaceApiKeyService;
      em: EntityManager;
    }) => Promise<T>,
  ): Promise<T> {
    const activeOrm = activeModule.get(MikroORM);
    return await RequestContext.run(
      async () => {
        const em = activeOrm.em.fork();
        RequestContext.set(EntityManager, em);
        const context = activeModule.get(AuthContextService);
        context.initialize({
          user,
          selectedWorkspace: workspace,
          member,
          session: Object.assign(new Session(), { user }),
        });
        return await run({
          system: activeModule.get(SystemApiKeyService),
          workspace: activeModule.get(WorkspaceApiKeyService),
          em,
        });
      },
      { type: "test", moduleRef: activeModule.get(ModuleRef) },
    );
  }

  /**
   * Executes real domain services with one authenticated request manager.
   * @param run - Creation or rollback operation to verify.
   * @param options - Optional permission and feature configuration for the request.
   * @returns Result of the domain operation.
   */
  async function inRequest<T>(
    run: (services: {
      system: SystemApiKeyService;
      workspace: WorkspaceApiKeyService;
      em: EntityManager;
    }) => Promise<T>,
    options?: AuthModuleOptions,
  ) {
    if (options) {
      return await fixture.withModule(options, (childModule) =>
        executeInModule(childModule, run),
      );
    }
    return await executeInModule(fixture.module, run);
  }

  /**
   * Reads committed records outside request-role restrictions.
   * @returns Isolated base-role entity manager.
   */
  function reader() {
    return fixture.orm.em.fork({ session: {} });
  }

  it("creates a system account and key from one input", async () => {
    const name = crypto.randomUUID();
    const result = await inRequest(({ system }) =>
      system.createSystemApiKey({ name, permissions: ["admin.user:read"] }),
    );
    const account = await reader().findOneOrFail(
      SystemAccount,
      result.entity.systemAccountId,
    );
    expect(account).toMatchObject({
      name,
      enabled: true,
      permissions: ["admin.user:read"],
    });
    expect(account.createdBy?.id).toBe(user.id);
    expect(Object.hasOwn(result.entity, "key")).toBe(false);
    expect(Reflect.get(result.entity, "key")).toBeUndefined();
    expect(
      await reader().count(SystemApiKey, {
        systemAccount: account,
      }),
    ).toBe(1);
  });

  it.each([{ permissions: [] }, { permissions: ["workspace:read"] }])(
    "creates a workspace service account with the intended grants $permissions",
    async ({ permissions }) => {
      const name = crypto.randomUUID();
      const result = await inRequest(({ workspace: keys }) =>
        keys.createWorkspaceApiKey(workspace, { name, permissions }),
      );
      const account = await reader().findOneOrFail(
        WorkspaceMember,
        result.entity.memberId,
      );
      expect(account).toMatchObject({
        name,
        type: "SERVICE_ACCOUNT",
        status: "ACTIVE",
        user: null,
        permissions,
        roles: permissions.length ? [] : ["member"],
      });
      expect(account.workspace.id).toBe(workspace.id);
      expect(result.entity.memberId).not.toBe(member.id);
      expect(await reader().count(ApiKey, { member: account })).toBe(1);
    },
  );

  it("uses provided owners without creating additional accounts", async () => {
    const account = await inRequest(
      async ({ system }) =>
        (
          await system.createSystemApiKey({
            name: crypto.randomUUID(),
            permissions: ["admin.user:read"],
          })
        ).entity.systemAccountId,
    );
    const before = {
      accounts: await reader().count(SystemAccount),
      members: await reader().count(WorkspaceMember),
    };
    await inRequest(async ({ system, workspace: keys }) => {
      expect(
        (
          await system.createSystemApiKey({
            systemAccountId: account,
            name: "Existing",
            permissions: ["admin.user:read"],
          })
        ).entity.systemAccountId,
      ).toBe(account);
      expect(
        (
          await keys.createWorkspaceApiKey(workspace, {
            member: member.id,
            name: "Personal",
          })
        ).entity.memberId,
      ).toBe(member.id);
    });
    expect(await reader().count(SystemAccount)).toBe(before.accounts);
    expect(await reader().count(WorkspaceMember)).toBe(before.members);
  });

  it.each(["system", "workspace"] as const)(
    "requires separate owner-creation permission for a new %s account",
    async (scope) => {
      let accountId: string | undefined;
      if (scope === "system") {
        accountId = await inRequest(
          async ({ system }) =>
            (
              await system.createSystemApiKey({
                name: crypto.randomUUID(),
                permissions: ["admin.user:read"],
              })
            ).entity.systemAccountId,
        );
      }
      const options = withAuthTestFeatures({
        features: { workspace: { enabled: true } },
        buildAbility: ({ builder: { cannot } }) => {
          cannot("write", scope === "system" ? SystemAccount : WorkspaceMember);
        },
      });
      await inRequest(async ({ system, workspace: keys }) => {
        if (scope === "system") {
          await system.createSystemApiKey({
            systemAccountId: accountId,
            name: "Existing owner allowed",
            permissions: ["admin.user:read"],
          });
        } else {
          await keys.createWorkspaceApiKey(workspace, {
            member: member.id,
            name: "Existing owner allowed",
            permissions: ["workspace:read"],
          });
        }
      }, options);
      const name = crypto.randomUUID();
      await expect(
        inRequest(async ({ system, workspace: keys }) => {
          if (scope === "system") {
            await system.createSystemApiKey({
              name,
              permissions: ["admin.user:read"],
            });
          } else {
            await keys.createWorkspaceApiKey(workspace, {
              name,
              permissions: ["workspace:read"],
            });
          }
        }, options),
      ).rejects.toThrow("not allowed");
      expect(
        scope === "system"
          ? await reader().count(SystemAccount, { name })
          : await reader().count(WorkspaceMember, { name }),
      ).toBe(0);
      expect(await reader().count(ApiKey, { name })).toBe(0);
    },
  );

  it.each(["system", "workspace"] as const)(
    "rolls back the new %s account when key field authorization fails",
    async (scope) => {
      const name = crypto.randomUUID();
      const options = withAuthTestFeatures({
        features: { workspace: { enabled: true } },
        buildAbility: ({ builder: { cannot } }) => {
          cannot("write", scope === "system" ? SystemApiKey : WorkspaceApiKey, [
            "prefix",
          ]);
        },
      });
      await expect(
        inRequest(async ({ system, workspace: keys }) => {
          if (scope === "system") {
            await system.createSystemApiKey({
              name,
              prefix: "restricted_",
              permissions: ["admin.user:read"],
            });
          } else {
            await keys.createWorkspaceApiKey(workspace, {
              name,
              prefix: "restricted_",
              permissions: ["workspace:read"],
            });
          }
        }, options),
      ).rejects.toThrow("not allowed");
      expect(
        scope === "system"
          ? await reader().count(SystemAccount, { name })
          : await reader().count(WorkspaceMember, { name }),
      ).toBe(0);
      expect(await reader().count(ApiKey, { name })).toBe(0);
    },
  );

  it.each(["system", "workspace"] as const)(
    "rolls back both %s records with an outer transaction",
    async (scope) => {
      const name = crypto.randomUUID();
      await expect(
        inRequest(async ({ system, workspace: keys, em }) => {
          await em.transactional(async () => {
            if (scope === "system") {
              await system.createSystemApiKey({
                name,
                permissions: ["admin.user:read"],
              });
            } else {
              await keys.createWorkspaceApiKey(workspace, {
                name,
                permissions: ["workspace:read"],
              });
            }
            throw new Error("Rollback requested");
          });
        }),
      ).rejects.toThrow("Rollback requested");
      expect(
        scope === "system"
          ? await reader().count(SystemAccount, { name })
          : await reader().count(WorkspaceMember, { name }),
      ).toBe(0);
      expect(await reader().count(ApiKey, { name })).toBe(0);
    },
  );
});
