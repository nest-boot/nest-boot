import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import { EntityManager as ContextEntityManager } from "@mikro-orm/core";
import { type EntityManager, MikroORM } from "@mikro-orm/pglite";
import { REQUEST, RequestContext } from "@nest-boot/request-context";
import type { Request } from "express";

import { SystemAccountService } from "../../src/admin/services/system-account.service.js";
import { SystemAccount } from "../../src/api-key/entities/system-account.entity.js";
import { SystemApiKey } from "../../src/api-key/entities/system-api-key.entity.js";
import { ApiKeyAuthenticationService } from "../../src/api-key/services/api-key-authentication.service.js";
import { SystemApiKeyService } from "../../src/api-key/services/system-api-key.service.js";
import type { ApiKeyRecord } from "../../src/api-key/types/api-key-record.type.js";
import { Session } from "../../src/core/entities/session.entity.js";
import { User } from "../../src/core/entities/user.entity.js";
import type { AuthModuleOptions } from "../../src/core/interfaces/auth-module-options.interface.js";
import { AuthMiddleware } from "../../src/core/middlewares/auth.middleware.js";
import type { SessionService } from "../../src/core/services/session.service.js";
import { entities, workspaceEntities } from "../../src/index.js";
import { Workspace } from "../../src/workspace/entities/workspace.entity.js";
import {
  createTestApiKeyService,
  createTestAuthContext,
} from "./auth-context.fixture.js";
import { withAuthTestFeatures } from "./enabled-auth-features.fixture.js";
import { testRepositories } from "./repositories.fixture.js";

/** Default module options shared across system account e2e tests. */
export const SYSTEM_ACCOUNT_TEST_OPTIONS: AuthModuleOptions = {
  features: {
    workspace: { enabled: true },
    apiKey: {
      system: {
        enabled: true,
        defaultPrefix: "machine_",
        allowedPermissions: [
          "user:read",
          "workspace:read-any",
          "workspace:update-any",
          "workspace:delete-any",
        ],
      },
    },
  },
};

/** Shared PGlite harness state and helpers for system account e2e specs. */
export interface SystemAccountTestHarness {
  orm: MikroORM;
  administrator: User;
  ordinary: User;
  workspace: Workspace;
  otherWorkspace: Workspace;
  asAdministrator: <T>(
    callback: (
      accounts: SystemAccountService,
      keys: SystemApiKeyService,
      em: EntityManager,
    ) => Promise<T>,
    user?: User,
  ) => Promise<T>;
  issue: (permissions?: string[]) => Promise<{
    account: SystemAccount;
    entity: ApiKeyRecord<SystemApiKey>;
    apiKey: string;
  }>;
  withKey: <T>(
    plaintext: string,
    callback: (em: EntityManager) => T | Promise<T>,
  ) => Promise<T>;
}

/**
 * Initializes an in-memory PGlite MikroORM instance with seeded users, workspaces, and helpers for system account e2e tests.
 * @returns The initialized test harness.
 */
export async function createSystemAccountTestHarness(): Promise<SystemAccountTestHarness> {
  const orm = await MikroORM.init({
    dbName: "memory://",
    context: () =>
      RequestContext.isActive()
        ? RequestContext.get(ContextEntityManager)
        : undefined,
    metadataCache: { enabled: false },
    entities: [...entities, ...workspaceEntities],
  });
  await orm.em.execute("create role authenticated nologin noinherit");
  await orm.em.execute("create role anonymous nologin noinherit");
  await orm.em.execute("grant anonymous, authenticated to current_user");
  await orm.em.execute(
    "grant usage on schema public to anonymous, authenticated",
  );
  await orm.em.execute(
    "alter default privileges in schema public grant all on tables to anonymous, authenticated",
  );
  await orm.em.execute(
    "alter default privileges in schema public grant all on sequences to anonymous, authenticated",
  );
  await orm.schema.create();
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

  const asAdministrator = async <T>(
    callback: (
      accounts: SystemAccountService,
      keys: SystemApiKeyService,
      em: EntityManager,
    ) => Promise<T>,
    user = administrator,
  ): Promise<T> =>
    await RequestContext.run(
      async () => {
        const em = orm.em.fork({
          session: {
            role: "authenticated",
            variables: { "app.auth.user.id": user.id },
          },
        });
        RequestContext.set(ContextEntityManager, em);
        RequestContext.set(User, user);
        RequestContext.set(Session, Object.assign(new Session(), { user }));
        createTestAuthContext(
          undefined,
          withAuthTestFeatures(SYSTEM_ACCOUNT_TEST_OPTIONS),
        ).refresh();
        return await callback(
          new SystemAccountService(
            testRepositories(orm.em).systemAccount,
            em,
            withAuthTestFeatures(SYSTEM_ACCOUNT_TEST_OPTIONS),
          ),
          new SystemApiKeyService(
            testRepositories(orm.em).systemApiKey,
            testRepositories(orm.em).systemAccount,
            em,
            withAuthTestFeatures(SYSTEM_ACCOUNT_TEST_OPTIONS),
            createTestApiKeyService(
              em,
              withAuthTestFeatures(SYSTEM_ACCOUNT_TEST_OPTIONS),
            ),
            new SystemAccountService(
              testRepositories(orm.em).systemAccount,
              em,
              withAuthTestFeatures(SYSTEM_ACCOUNT_TEST_OPTIONS),
            ),
          ),
          em,
        );
      },
      { type: "test" },
    );

  const issue = async (permissions = ["user:read", "workspace:read-any"]) =>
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

  const withKey = async <T>(
    plaintext: string,
    callback: (em: EntityManager) => T | Promise<T>,
  ): Promise<T> =>
    await RequestContext.run(
      async () => {
        const em = orm.em.fork({ useContext: true });
        RequestContext.set(ContextEntityManager, em);
        RequestContext.set(REQUEST, {
          headers: {
            authorization: `Bearer ${plaintext}`,
            "x-workspace": otherWorkspace.id,
          },
        } as unknown as Request);
        const middleware = new AuthMiddleware(
          withAuthTestFeatures(SYSTEM_ACCOUNT_TEST_OPTIONS),
          {
            getCurrentAuthenticatedSession: () => Promise.resolve(null),
          } as unknown as SessionService,
          new ApiKeyAuthenticationService(
            testRepositories(orm.em).apiKey,
            testRepositories(orm.em).systemAccount,
            testRepositories(orm.em).user,
            testRepositories(orm.em).workspaceMember,
            orm.em,
            withAuthTestFeatures(SYSTEM_ACCOUNT_TEST_OPTIONS),
          ),
          createTestAuthContext(
            em,
            withAuthTestFeatures(SYSTEM_ACCOUNT_TEST_OPTIONS),
          ),
        );
        let error: unknown;
        const request = RequestContext.get<Request>(REQUEST);
        assert(request);
        await middleware.use(request, {} as never, (failure?: unknown) => {
          error = failure;
        });
        if (error) {
          throw error instanceof Error
            ? error
            : new Error("Authentication failed", { cause: error });
        }
        createTestAuthContext(
          undefined,
          withAuthTestFeatures(SYSTEM_ACCOUNT_TEST_OPTIONS),
        ).refresh();
        return await callback(em);
      },
      { type: "http" },
    );

  return {
    orm,
    administrator,
    ordinary,
    workspace,
    otherWorkspace,
    asAdministrator,
    issue,
    withKey,
  };
}
