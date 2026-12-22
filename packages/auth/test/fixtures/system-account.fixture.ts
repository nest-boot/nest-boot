import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import {
  EntityManager as ContextEntityManager,
  MikroORM as CoreMikroORM,
} from "@mikro-orm/core";
import type { EntityManager, MikroORM } from "@mikro-orm/pglite";
import { REQUEST, RequestContext } from "@nest-boot/request-context";
import { ModuleRef } from "@nestjs/core";
import type { TestingModule, TestingModuleBuilder } from "@nestjs/testing";
import type { Request } from "express";

import { SystemAccountService } from "../../src/admin/services/system-account.service.js";
import { SystemAccount } from "../../src/api-key/entities/system-account.entity.js";
import type { SystemApiKey } from "../../src/api-key/entities/system-api-key.entity.js";
import { SystemApiKeyService } from "../../src/api-key/services/system-api-key.service.js";
import type { ApiKeyRecord } from "../../src/api-key/types/api-key-record.type.js";
import { Session } from "../../src/core/entities/session.entity.js";
import { User } from "../../src/core/entities/user.entity.js";
import type { AuthModuleOptions } from "../../src/core/interfaces/auth-module-options.interface.js";
import { AuthMiddleware } from "../../src/core/middlewares/auth.middleware.js";
import { AuthContextService } from "../../src/core/services/auth-context.service.js";
import { Workspace } from "../../src/workspace/entities/workspace.entity.js";
import { createAuthRlsFixture } from "./auth-rls.fixture.js";

/** Default module options shared across system account e2e tests. */
export const SYSTEM_ACCOUNT_TEST_OPTIONS: AuthModuleOptions = {
  features: {
    workspace: { enabled: true },
    apiKey: {
      system: {
        enabled: true,
        defaultPrefix: "machine_",
        allowedPermissions: [
          "admin.user:read",
          "admin.workspace:read",
          "admin.workspace:update",
          "admin.workspace:delete",
        ],
      },
    },
  },
};

/** Shared PGlite Nest DI harness state and helpers for system account e2e specs. */
export interface SystemAccountTestHarness {
  module: TestingModule;
  orm: MikroORM;
  administrator: User;
  ordinary: User;
  workspace: Workspace;
  otherWorkspace: Workspace;
  close: () => Promise<void>;
  withModule: <T>(
    options: AuthModuleOptions,
    callback: (module: TestingModule) => Promise<T>,
    config?: {
      rawFeatures?: boolean;
      customize?: (builder: TestingModuleBuilder) => TestingModuleBuilder;
    },
  ) => Promise<T>;
  asAdministrator: <T>(
    callback: (
      accounts: SystemAccountService,
      keys: SystemApiKeyService,
      em: EntityManager,
      activeModule: TestingModule,
    ) => Promise<T>,
    user?: User,
    customOptions?: AuthModuleOptions,
  ) => Promise<T>;
  issue: (permissions?: string[]) => Promise<{
    account: SystemAccount;
    entity: ApiKeyRecord<SystemApiKey>;
    apiKey: string;
  }>;
  withKey: <T>(
    plaintext: string,
    callback: (
      em: EntityManager,
      activeModule: TestingModule,
    ) => T | Promise<T>,
  ) => Promise<T>;
}

/**
 * Initializes a Nest TestingModule backed by in-memory PGlite with seeded users, workspaces, and DI helpers.
 * @returns The initialized test harness.
 */
export async function createSystemAccountTestHarness(): Promise<SystemAccountTestHarness> {
  const rls = await createAuthRlsFixture({
    authOptions: SYSTEM_ACCOUNT_TEST_OPTIONS,
    seedBoundaryWorkspace: false,
  });
  const { module, orm, close, withModule } = rls;

  try {
    const seedEm = orm.em.fork();
    const administrator = seedEm.create(User, {
      name: "Administrator",
      email: "admin@example.test",
      emailVerified: true,
      roles: ["admin"],
    });
    const ordinary = seedEm.create(User, {
      name: "Ordinary",
      email: "ordinary@example.test",
      emailVerified: true,
    });
    const workspace = seedEm.create(Workspace, {
      name: "First tenant",
      slug: "first-tenant",
    });
    const otherWorkspace = seedEm.create(Workspace, {
      name: "Second tenant",
      slug: "second-tenant",
    });
    await seedEm
      .persist([administrator, ordinary, workspace, otherWorkspace])
      .flush();

    const runAsAdministrator = async <T>(
      activeModule: TestingModule,
      user: User,
      callback: (
        accounts: SystemAccountService,
        keys: SystemApiKeyService,
        em: EntityManager,
        activeModule: TestingModule,
      ) => Promise<T>,
    ): Promise<T> =>
      await RequestContext.run(
        async () => {
          const activeOrm = activeModule.get<MikroORM>(CoreMikroORM);
          const em = activeOrm.em.fork({
            useContext: true,
            session: {
              role: "authenticated",
              variables: { "app.auth.user.id": user.id },
            },
          });
          RequestContext.set(ContextEntityManager, em);
          RequestContext.set(User, user);
          RequestContext.set(Session, Object.assign(new Session(), { user }));
          activeModule.get(AuthContextService).refresh();
          return await callback(
            activeModule.get(SystemAccountService),
            activeModule.get(SystemApiKeyService),
            em,
            activeModule,
          );
        },
        { type: "test", moduleRef: activeModule.get(ModuleRef) },
      );

    const asAdministrator: SystemAccountTestHarness["asAdministrator"] = async (
      callback,
      user = administrator,
      customOptions,
    ) => {
      if (customOptions) {
        return await withModule(customOptions, (childModule) =>
          runAsAdministrator(childModule, user, callback),
        );
      }
      return await runAsAdministrator(module, user, callback);
    };

    const issue = async (
      permissions = ["admin.user:read", "admin.workspace:read"],
    ) =>
      await asAdministrator(async (accounts, keys) => {
        const account = await accounts.createSystemAccount({
          name: randomUUID(),
          permissions,
        });
        const key = await keys.createSystemApiKey({
          systemAccountId: account.id,
          name: "Integration",
          permissions,
        });
        assert.match(key.apiKey, /^machine_/);
        return { account, ...key };
      });

    const withKey: SystemAccountTestHarness["withKey"] = async (
      plaintext,
      callback,
    ) =>
      await RequestContext.run(
        async () => {
          const request = {
            headers: {
              authorization: `Bearer ${plaintext}`,
              "x-workspace": otherWorkspace.id,
            },
          } as unknown as Request;
          RequestContext.set(REQUEST, request);
          const middleware = module.get(AuthMiddleware);
          let error: unknown;
          await middleware.use(request, {} as never, (failure?: unknown) => {
            error = failure;
          });
          if (error) {
            throw error instanceof Error
              ? error
              : new Error("Authentication failed", { cause: error });
          }
          module.get(AuthContextService).refresh();
          return await callback(
            RequestContext.getOrThrow(ContextEntityManager) as EntityManager,
            module,
          );
        },
        { type: "http", moduleRef: module.get(ModuleRef) },
      );

    return {
      module,
      orm,
      administrator,
      ordinary,
      workspace,
      otherWorkspace,
      close,
      withModule,
      asAdministrator,
      issue,
      withKey,
    };
  } catch (error) {
    await close();
    throw error;
  }
}
