import { randomBytes } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { PgliteDriver } from "@mikro-orm/pglite";
import { DatabaseModule } from "@nest-boot/database";
import {
  Field,
  GraphQLModule,
  GraphQLSchemaHost,
  ObjectType,
  Query,
  Resolver,
} from "@nest-boot/graphql";
import { HashService } from "@nest-boot/hash";
import { Mailer } from "@nest-boot/mailer";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import {
  coerceInputValue,
  graphql,
  isEnumType,
  isInputObjectType,
} from "graphql";

import { AuthModule } from "../../src/auth.module.js";
import { WorkspaceMemberService } from "../../src/workspace/services/workspace-member.service.js";

class BrokenProvider {
  onModuleInit() {
    throw new Error("Initialization failed");
  }
}

let directory: string;
const containers = new Set<Pick<INestApplication, "close">>();

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "auth-enums-"));
});

afterEach(async () => {
  for (const container of containers) {
    await container.close();
  }
  containers.clear();
  await rm(directory, { recursive: true, force: true });
});

const start = async (name: string, fail = false) => {
  const autoSchemaFile = join(directory, name + ".gql");
  const module = await Test.createTestingModule({
    imports: [
      DatabaseModule.forRoot({
        driver: PgliteDriver,
        dbName: "memory://",
        entities: [],
        healthCheck: false,
      }),
      GraphQLModule.forRoot({ autoSchemaFile, graphiql: false }),
      AuthModule.forRoot<string>({
        features: {
          admin: { enabled: true },
          workspace: { enabled: true, roles: { [name]: [] } },
          user: { permissions: [`${name}:read`], roles: { [name]: [] } },
        },
        secret: randomBytes(36).toString("hex"),
        baseURL: "http://localhost",
      }),
    ],
    providers: fail ? [BrokenProvider] : [],
  })
    .overrideProvider(Mailer)
    .useValue({ close: vi.fn() })
    .overrideProvider(HashService)
    .useValue({})
    .compile();
  const app = module.createNestApplication();
  app.useLogger(false);
  // Nest rethrows a failed initialization on app.close(). Close its container directly.
  containers.add(fail ? module : app);
  await app.init();
  const sdl = await readFile(autoSchemaFile, "utf8");
  expect(sdl).toContain("enum UserPermission");
  expect(sdl).toContain(name.toUpperCase() + "__READ");
  expect(sdl).not.toContain("scalar UserPermission");
  return app;
};

/**
 * @param app - Running application.
 * @param name - Expected role and permission prefix.
 * @param other - Prefix configured only in a different application.
 */
async function check(app: INestApplication, name: string, other: string) {
  const members = app.get(WorkspaceMemberService);
  expect(members.isRoleDefined(name)).toBe(true);
  expect(members.isRoleDefined(other)).toBe(false);
  const schema = app.get(GraphQLSchemaHost).schema;
  const result = await graphql({
    schema,
    source: '{ __type(name: "UserRole") { kind enumValues { name } } }',
  });
  expect(result).toEqual({
    data: {
      __type: {
        kind: "ENUM",
        enumValues: ["ADMIN", name.toUpperCase(), "USER"]
          .sort()
          .map((value) => ({ name: value })),
      },
    },
  });
  const role = schema.getType("WorkspaceRole");
  assert(isEnumType(role));
  expect(role.coerceInputValue(name.toUpperCase())).toBe(name);
  expect(() => role.coerceInputValue(other.toUpperCase())).toThrow();
  const input = schema.getType("UserRolesSetInput");
  assert(isInputObjectType(input));
  expect(coerceInputValue({ roles: [name.toUpperCase()] }, input)).toEqual({
    roles: [name],
  });
  expect(
    coerceInputValue({ roles: [other.toUpperCase()] }, input),
  ).toBeUndefined();
  const permission = schema.getType("UserPermission");
  assert(isEnumType(permission));
  expect(permission.coerceOutputValue(`${name}:read`)).toBe(
    `${name.toUpperCase()}__READ`,
  );
  expect(() => permission.coerceOutputValue(`${other}:read`)).toThrow();
}

it.each([
  ["alpha", "beta"],
  ["beta", "alpha"],
] as const)(
  "isolates parallel applications when %s closes first",
  async (closed, remaining) => {
    const [alpha, beta] = await Promise.all([start("alpha"), start("beta")]);
    const apps = { alpha, beta };
    await check(alpha, "alpha", "beta");
    await check(beta, "beta", "alpha");
    await apps[closed].close();
    containers.delete(apps[closed]);
    await check(apps[remaining], remaining, closed);
    const next = await start("gamma");
    await check(apps[remaining], remaining, "gamma");
    await check(next, "gamma", closed);
  },
);

it("keeps matching catalogs independent through another application's failed bootstrap", async () => {
  const first = await start("alpha");
  const matching = await start("alpha");
  await check(matching, "alpha", "beta");
  await expect(start("beta", true)).rejects.toThrow("Initialization failed");
  await check(first, "alpha", "beta");
  await check(await start("gamma"), "gamma", "beta");
});

it("starts an unrelated GraphQL application without the other app's Auth types", async () => {
  const auth = await start("alpha");
  @ObjectType("Monitor", { description: "An explicitly included type." })
  class HealthMonitor {
    @Field(() => String, { description: "Monitor name." })
    name!: string;
  }
  @Resolver()
  class HealthResolver {
    @Query(() => Boolean, { description: "Whether the service is ready." })
    healthy() {
      return true;
    }
  }
  const module = await Test.createTestingModule({
    imports: [
      GraphQLModule.forFeature({ types: [HealthMonitor] }),
      GraphQLModule.forRoot({
        autoSchemaFile: true,
      }),
    ],
    providers: [HealthResolver],
  }).compile();
  const app = module.createNestApplication();
  containers.add(app);
  app.useLogger(false);
  await app.init();
  const schema = app.get(GraphQLSchemaHost).schema;
  expect(schema.getType("UserRole")).toBeUndefined();
  expect(schema.getType("Monitor")).toBeDefined();
  expect(await graphql({ schema, source: "{healthy}" })).toEqual({
    data: { healthy: true },
  });
  await check(auth, "alpha", "beta");
});
