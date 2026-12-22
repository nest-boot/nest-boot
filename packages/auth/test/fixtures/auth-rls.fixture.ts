import { type EntityClass, MikroORM } from "@mikro-orm/core";
import { type MikroORM as PgliteORM, PgliteDriver } from "@mikro-orm/pglite";
import { DatabaseModule } from "@nest-boot/database";
import { HashService } from "@nest-boot/hash";
import { Mailer } from "@nest-boot/mailer";
import { ModuleRef } from "@nestjs/core";
import {
  Test,
  type TestingModule,
  type TestingModuleBuilder,
} from "@nestjs/testing";

import {
  AuthModule,
  type AuthModuleOptions,
  Workspace,
} from "../../src/index.js";
import { withAuthTestFeatures } from "./enabled-auth-features.fixture.js";

/** Fixed UUID for the shared boundary workspace fixture used across auth RLS e2e tests. */
export const AUTH_RLS_BOUNDARY_WORKSPACE_ID =
  "00000000-0000-4000-8000-000000000001";

const DEFAULT_RLS_TEST_SECRET =
  "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_";

/** Options for bootstrapping an in-memory PGlite Nest testing container with RLS roles. */
export interface CreateAuthRlsFixtureOptions {
  extraEntities?: EntityClass<object>[];
  extraRoles?: string[];
  authOptions?: AuthModuleOptions;
  seedBoundaryWorkspace?: boolean;
}

/** Nest testing container and shared PGlite helper for auth RLS e2e suites. */
export interface AuthRlsFixture {
  module: TestingModule;
  moduleRef: ModuleRef;
  orm: PgliteORM;
  close: () => Promise<void>;
  withModule: <T>(
    options: AuthModuleOptions,
    callback: (module: TestingModule) => Promise<T>,
    config?: {
      rawFeatures?: boolean;
      customize?: (builder: TestingModuleBuilder) => TestingModuleBuilder;
    },
  ) => Promise<T>;
}

/**
 * Normalizes auth module options for PGlite RLS tests with required secret and baseURL defaults.
 * @param options - Caller-supplied auth module options.
 * @param rawFeatures - Whether to skip automatic test feature enablement.
 * @returns Normalized AuthModuleOptions ready for AuthModule.forRoot.
 */
function normalizeRlsAuthOptions(
  options: AuthModuleOptions = {},
  rawFeatures = false,
): AuthModuleOptions {
  const base: AuthModuleOptions = {
    secret: DEFAULT_RLS_TEST_SECRET,
    baseURL: "http://localhost:3000",
    ...options,
    ...(rawFeatures
      ? {}
      : {
          features: {
            workspace: { enabled: true },
            ...options.features,
          },
        }),
  };
  return rawFeatures ? base : withAuthTestFeatures(base);
}

/**
 * Applies standard test overrides for Mailer and HashService unless custom Better Auth hashing is under test.
 * @param builder - TestingModuleBuilder to configure.
 * @returns Configured TestingModuleBuilder.
 */
function applyDefaultOverrides(
  builder: TestingModuleBuilder,
): TestingModuleBuilder {
  return builder
    .overrideProvider(Mailer)
    .useValue({
      close: () => undefined,
      sendMail: () => Promise.resolve(),
    })
    .overrideProvider(HashService)
    .useValue({
      hash: (value: string) => Promise.resolve(`hashed:${value}`),
      verify: (hash: string, value: string) =>
        Promise.resolve(hash === `hashed:${value}`),
    });
}

/**
 * Initializes a Nest TestingModule backed by in-memory PGlite, RLS roles, and optional boundary workspace fixture.
 * @param options - Optional extra entities, AuthModule options, and seeding flags.
 * @returns Initialized AuthRlsFixture with teardown and child-module helpers.
 */
export async function createAuthRlsFixture(
  options: CreateAuthRlsFixtureOptions = {},
): Promise<AuthRlsFixture> {
  const {
    extraEntities = [],
    extraRoles = [],
    authOptions,
    seedBoundaryWorkspace = true,
  } = options;
  const resolvedAuthOptions = normalizeRlsAuthOptions(authOptions);
  const module = await applyDefaultOverrides(
    Test.createTestingModule({
      imports: [
        DatabaseModule.forRoot({
          driver: PgliteDriver,
          dbName: "memory://",
          entities: extraEntities,
          healthCheck: false,
        }),
        AuthModule.forRoot(resolvedAuthOptions),
      ],
    }),
  ).compile();

  try {
    await module.init();
    const orm = module.get<PgliteORM>(MikroORM);
    await orm.em.execute("create role anonymous nologin noinherit");
    await orm.em.execute("create role authenticated nologin noinherit");
    for (const role of extraRoles) {
      await orm.em.execute(`create role ${role} nologin noinherit`);
      await orm.em.execute(`grant ${role} to current_user`);
    }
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
    if (seedBoundaryWorkspace) {
      await orm.em.fork().insert(Workspace, {
        id: AUTH_RLS_BOUNDARY_WORKSPACE_ID,
        name: "Workspace boundary fixture",
        slug: "workspace-boundary-fixture",
      });
    }

    const withModule: AuthRlsFixture["withModule"] = async (
      customOptions,
      callback,
      config,
    ) => {
      const pglite = await orm.em.getConnection().getNativeClient();
      let builder = applyDefaultOverrides(
        Test.createTestingModule({
          imports: [
            DatabaseModule.forRoot({
              driver: PgliteDriver,
              dbName: "memory://",
              driverOptions: { pglite },
              entities: extraEntities,
              healthCheck: false,
            }),
            AuthModule.forRoot(
              normalizeRlsAuthOptions(customOptions, config?.rawFeatures),
            ),
          ],
        }),
      );
      if (config?.customize) {
        builder = config.customize(builder);
      }
      const childModule = await builder.compile();
      try {
        await childModule.init();
        return await callback(childModule);
      } finally {
        await childModule.close();
      }
    };

    return {
      module,
      moduleRef: module.get(ModuleRef),
      orm,
      close: () => module.close(),
      withModule,
    };
  } catch (error) {
    await module.close();
    throw error;
  }
}
