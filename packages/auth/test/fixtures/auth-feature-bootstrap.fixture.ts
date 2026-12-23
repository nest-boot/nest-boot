import assert from "node:assert/strict";

import { MikroORM } from "@mikro-orm/core";
import { type MikroORM as PgliteORM, PgliteDriver } from "@mikro-orm/pglite";
import { DatabaseModule } from "@nest-boot/database";
import {
  Args,
  GraphQLModule,
  GraphQLSchemaHost,
  ID,
  Query,
  Resolver,
} from "@nest-boot/graphql";
import { HashService } from "@nest-boot/hash";
import { Mailer } from "@nest-boot/mailer";
import {
  type ExecutionContext,
  Inject,
  Injectable,
  Scope,
} from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import type { GraphQLInputObjectType, GraphQLObjectType } from "graphql";

import { AdminUserService } from "../../src/admin/services/admin-user.service.js";
import { SystemAccountService } from "../../src/admin/services/system-account.service.js";
import { ApiKey } from "../../src/api-key/entities/api-key.entity.js";
import { SystemAccount } from "../../src/api-key/entities/system-account.entity.js";
import { SystemApiKey } from "../../src/api-key/entities/system-api-key.entity.js";
import { UserApiKey } from "../../src/api-key/entities/user-api-key.entity.js";
import { WorkspaceApiKey } from "../../src/api-key/entities/workspace-api-key.entity.js";
import { ApiKeyRepository } from "../../src/api-key/repositories/api-key.repository.js";
import { SystemApiKeyRepository } from "../../src/api-key/repositories/system-api-key.repository.js";
import { UserApiKeyRepository } from "../../src/api-key/repositories/user-api-key.repository.js";
import { WorkspaceApiKeyRepository } from "../../src/api-key/repositories/workspace-api-key.repository.js";
import { ApiKeyAuthenticationService } from "../../src/api-key/services/api-key-authentication.service.js";
import { SystemApiKeyService } from "../../src/api-key/services/system-api-key.service.js";
import { UserApiKeyService } from "../../src/api-key/services/user-api-key.service.js";
import { WorkspaceApiKeyService } from "../../src/api-key/services/workspace-api-key.service.js";
import { hashApiKey } from "../../src/api-key/utils/hash-api-key.util.js";
import { AuthModule } from "../../src/auth.module.js";
import { User } from "../../src/core/entities/user.entity.js";
import { AuthGuard } from "../../src/core/guards/auth.guard.js";
import type { AuthFeatureOptions } from "../../src/core/interfaces/auth-feature-options.interface.js";
import type { AuthModuleOptions } from "../../src/core/interfaces/auth-module-options.interface.js";
import { UserService } from "../../src/core/services/user.service.js";
import { WorkspaceMember } from "../../src/workspace/entities/workspace-member.entity.js";

/** An application-owned guard retains ordinary Nest constructor injection. */
@Injectable()
class ApplicationAuthGuard extends AuthGuard {}

@Injectable()
class ApiKeyConsumer {
  constructor(
    @Inject(UserApiKeyService)
    readonly userApiKeyService: UserApiKeyService | null,
    @Inject(WorkspaceApiKeyService)
    readonly workspaceApiKeyService: WorkspaceApiKeyService | null,
    @Inject(SystemApiKeyService)
    readonly systemApiKeyService: SystemApiKeyService | null,
  ) {}
}

/** An application-owned endpoint whose authorization does not require the admin GraphQL API. */
@Resolver()
class FeatureUserResolver {
  constructor(private readonly userService: UserService) {}

  @Query(() => User, { nullable: true })
  async featureUser(
    @Args("id", { type: () => ID }) id: string,
  ): Promise<User | null> {
    return await this.userService.getUser(id);
  }
}

/**
 * Boots the actual module graph, checks optional schema/models, and exercises a session.
 * @param options - Feature configuration being tested.
 * @param options.primaryKey - Optional key strategy.
 * @param options.features - Switches passed to root registration.
 * @param expected - Independently specified API and persistence expectations.
 * @param expected.admin - Whether administrative management APIs should exist.
 * @param expected.workspace - Whether workspace identities should exist.
 * @param expected.owners - Credential owner types expected in persistence.
 */
export async function verifyAuthFeatures(
  options: {
    features?: AuthFeatureOptions;
    primaryKey?: AuthModuleOptions["primaryKey"];
  },
  expected: {
    admin: boolean;
    workspace: boolean;
    owners: ("User" | "WorkspaceMember" | "SystemAccount")[];
  },
): Promise<void> {
  const guardedHandlers = new Set<string>();
  const module = await Test.createTestingModule({
    providers: [
      FeatureUserResolver,
      {
        provide: APP_GUARD,
        scope: Scope.REQUEST,
        useFactory: () => ({
          canActivate(context: ExecutionContext) {
            guardedHandlers.add(context.getHandler().name);
            return true;
          },
        }),
      },
      ApplicationAuthGuard,
      ApiKeyConsumer,
    ],
    imports: [
      DatabaseModule.forRoot({
        driver: PgliteDriver,
        dbName: "memory://",
        entities: [],
      }),
      GraphQLModule.forRoot({ autoSchemaFile: true }),
      AuthModule.forRootAsync<string, string, string, string>({
        features: {
          user: {
            roles: { user: ["user-api-key:read", "user-api-key:write"] },
          },
          ...options.features,
        },
        useFactory: () => ({
          primaryKey: options.primaryKey,
          secret:
            "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_",
          baseURL: "http://localhost:3000",
          emailAndPassword: { requireEmailVerification: false },
        }),
      }),
    ],
  })
    .overrideProvider(Mailer)
    .useValue({ close: () => undefined, sendMail: () => Promise.resolve() })
    .overrideProvider(HashService)
    .useValue({
      hash: (value: string) => Promise.resolve("hashed:" + value),
      verify: (hash: string, value: string) =>
        Promise.resolve(hash === "hashed:" + value),
    })
    .compile();
  const app = module.createNestApplication();
  try {
    expect(module.get(ApplicationAuthGuard)).toBeInstanceOf(AuthGuard);
    const consumer = module.get(ApiKeyConsumer);
    expect(consumer.userApiKeyService).toBe(module.get(UserApiKeyService));
    expect(consumer.workspaceApiKeyService).toBe(
      module.get(WorkspaceApiKeyService),
    );
    expect(consumer.systemApiKeyService).toBe(module.get(SystemApiKeyService));
    await app.init();
    const orm = app.get<PgliteORM>(MikroORM);
    await orm.em.execute("create role authenticated nologin noinherit");
    await orm.em.execute("create role anonymous nologin noinherit");
    await orm.em.execute("grant authenticated, anonymous to current_user");
    await orm.em.execute(
      "grant usage on schema public to authenticated, anonymous",
    );
    await orm.em.execute(
      "alter default privileges in schema public grant all on tables to authenticated, anonymous",
    );
    await orm.em.execute(
      "alter default privileges in schema public grant all on sequences to authenticated, anonymous",
    );
    await orm.schema.create();
    const schema = app.get(GraphQLSchemaHost).schema;
    const queries = schema.getQueryType()?.getFields();
    const managedOwners = expected.owners.filter(
      (owner) => owner !== "SystemAccount" || expected.admin,
    );
    const systemManagement =
      expected.admin && expected.owners.includes("SystemAccount");
    assert(queries);
    const mutations = schema.getMutationType()?.getFields();
    assert(mutations);
    expect(!!queries.users).toBe(expected.admin);
    expect(!!queries.systemAccounts).toBe(expected.admin);
    expect(!!mutations.userImpersonationStart).toBe(expected.admin);
    expect(!!mutations.systemAccountCreate).toBe(expected.admin);
    expect(!!queries.selectedWorkspace).toBe(expected.workspace);
    expect(!!queries.oauthScopes).toBe(
      options.features?.oauthProvider?.enabled === true,
    );
    expect(!!schema.getType("OAuthScope")).toBe(
      options.features?.oauthProvider?.enabled === true,
    );
    expect(!!queries.workspaceApiKeys).toBe(
      expected.owners.includes("WorkspaceMember"),
    );
    expect(!!queries.systemApiKeys).toBe(systemManagement);
    expect(!!mutations.userApiKeyCreate).toBe(expected.owners.includes("User"));
    expect(!!mutations.workspaceApiKeyCreate).toBe(
      expected.owners.includes("WorkspaceMember"),
    );
    expect(!!mutations.systemApiKeyCreate).toBe(systemManagement);
    expect(!!mutations.userApiKeyRevoke).toBe(expected.owners.includes("User"));
    expect(!!mutations.workspaceApiKeyRevoke).toBe(
      expected.owners.includes("WorkspaceMember"),
    );
    expect(!!mutations.systemApiKeyRevoke).toBe(systemManagement);
    expect(mutations.userApiKeyDelete).toBeUndefined();
    expect(mutations.workspaceApiKeyDelete).toBeUndefined();
    expect(mutations.systemApiKeyDelete).toBeUndefined();
    expect(
      !!(schema.getType("User") as GraphQLObjectType).getFields().apiKeys,
    ).toBe(expected.owners.includes("User"));
    expect(schema.getType("ApiKey")).toBeUndefined();
    expect(!!schema.getType("SystemAccount")).toBe(expected.admin);
    for (const [type, identity] of [
      [UserApiKey, "User"],
      [WorkspaceApiKey, "WorkspaceMember"],
      [SystemApiKey, "SystemAccount"],
    ] as const) {
      expect(!!schema.getType(type.name)).toBe(
        managedOwners.includes(identity),
      );
    }
    expect(!!orm.getMetadata().find(ApiKey)).toBe(expected.owners.length > 0);
    expect(!!orm.getMetadata().find(SystemAccount)).toBe(
      expected.admin || expected.owners.includes("SystemAccount"),
    );
    expect(!!orm.getMetadata().find(WorkspaceMember)).toBe(expected.workspace);
    if (expected.owners.length > 0) {
      const expectedOwnerColumns = [
        ...(expected.owners.includes("WorkspaceMember")
          ? [{ column_name: "member_id" }]
          : []),
        ...(expected.owners.includes("SystemAccount")
          ? [{ column_name: "system_account_id" }]
          : []),
        ...(expected.owners.includes("User")
          ? [{ column_name: "user_id" }]
          : []),
      ];
      expect(
        await orm.em.execute(
          "select column_name from information_schema.columns where table_schema = 'public' and table_name = 'api_key' and column_name in ('user_id','member_id','system_account_id') order by column_name",
        ),
      ).toEqual(expectedOwnerColumns);
      const userActorEnabled =
        expected.owners.includes("User") ||
        expected.owners.includes("SystemAccount");
      const workspaceActorEnabled = expected.owners.includes("WorkspaceMember");
      const expectedActorColumns = [
        ...(userActorEnabled ? [{ column_name: "created_by_user_id" }] : []),
        ...(workspaceActorEnabled
          ? [{ column_name: "created_by_workspace_member_id" }]
          : []),
        ...(userActorEnabled
          ? [{ column_name: "last_modified_by_user_id" }]
          : []),
        ...(workspaceActorEnabled
          ? [{ column_name: "last_modified_by_workspace_member_id" }]
          : []),
        ...(userActorEnabled ? [{ column_name: "revoked_by_user_id" }] : []),
        ...(workspaceActorEnabled
          ? [{ column_name: "revoked_by_workspace_member_id" }]
          : []),
      ];
      expect(
        await orm.em.execute(
          "select column_name from information_schema.columns where table_schema = 'public' and table_name = 'api_key' and column_name like '%_by_%_id' order by column_name",
        ),
      ).toEqual(expectedActorColumns);
    }
    for (const [token, enabled] of [
      [ApiKeyRepository, expected.owners.length > 0],
      [UserApiKeyRepository, expected.owners.includes("User")],
      [WorkspaceApiKeyRepository, expected.owners.includes("WorkspaceMember")],
      [SystemApiKeyRepository, expected.owners.includes("SystemAccount")],
      [ApiKeyAuthenticationService, expected.owners.length > 0],
      [AdminUserService, expected.admin],
      [SystemAccountService, expected.admin],
      [UserApiKeyService, expected.owners.includes("User")],
      [WorkspaceApiKeyService, expected.owners.includes("WorkspaceMember")],
      [SystemApiKeyService, systemManagement],
    ] as const) {
      if (enabled) {
        expect(app.get(token)).toBeInstanceOf(token);
      } else {
        expect(app.get(token)).toBeNull();
      }
    }
    for (const scope of ["User", "Workspace", "System"]) {
      const input = schema.getType(`${scope}ApiKeyUpdateInput`) as
        | GraphQLInputObjectType
        | undefined;
      if (input) {
        expect(input.getFields()).not.toHaveProperty("enabled");
        expect(input.getFields()).not.toHaveProperty("revokedAt");
        const output = schema.getType(`${scope}ApiKey`) as GraphQLObjectType;
        expect(output.getFields()).not.toHaveProperty("enabled");
        expect(output.getFields()).toHaveProperty("revokedAt");
      }
    }
    expect(schema.getType("ApiKeyOwner")).toBeUndefined();

    await app.listen(0, "127.0.0.1");
    const url = await app.getUrl();
    const signup = await fetch(url + "/api/auth/sign-up/email", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3000",
      },
      body: JSON.stringify({
        name: "Feature user",
        email: "features@example.test",
        password: "valid-password",
      }),
    });
    expect(signup.ok).toBe(true);
    const cookies = signup.headers
      .getSetCookie()
      .map((cookie) => cookie.split(";")[0])
      .join("; ");
    const body = (await signup.json()) as { user: { id: string } };
    if (options.primaryKey?.type === "bigint") {
      expect(body.user.id).toMatch(/^\d{16,}$/);
    }
    const graphql = async (
      query: string,
      variables: Record<string, unknown> = {},
      headers: Record<string, string> = {},
    ) => {
      const response = await fetch(url + "/graphql", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: cookies,
          ...headers,
        },
        body: JSON.stringify({ query, variables }),
      });
      return (await response.json()) as {
        data?: Record<string, any>;
        errors?: { message: string; extensions?: { code?: string } }[];
      };
    };
    const verifyRevocation = async (
      scope: "User" | "Workspace" | "System",
      created: { apiKey: string; entity: { id: string } },
      headers: Record<string, string> = {},
    ) => {
      const record = await orm.em
        .fork()
        .findOneOrFail(ApiKey, created.entity.id, { populate: ["key"] });
      expect(record.revokedAt).toBeNull();
      const operation = `${scope.toLowerCase()}ApiKeyRevoke`;
      const source = `mutation($id: ID!) { ${operation}(id: $id) {id revokedAt} }`;
      const revoked = await graphql(
        source,
        { id: record.id },
        scope === "System"
          ? headers
          : {
              ...headers,
              cookie: "",
              authorization: `Bearer ${created.apiKey}`,
            },
      );
      expect(revoked.errors).toBeUndefined();
      const timestamp = revoked.data?.[operation].revokedAt;
      expect(timestamp).toEqual(expect.any(String));
      const repeated = await graphql(source, { id: record.id }, headers);
      expect(repeated.errors).toBeUndefined();
      expect(repeated.data?.[operation].revokedAt).toBe(timestamp);
      const stored = await orm.em
        .fork()
        .findOneOrFail(ApiKey, record.id, { populate: ["key"] });
      expect(stored.revokedAt?.toISOString()).toBe(timestamp);
      expect(stored.permissions).toEqual(record.permissions);
      expect(stored.key).toBe(record.key);
      const rejected = await fetch(url + "/graphql", {
        method: "POST",
        headers: {
          ...headers,
          "content-type": "application/json",
          authorization: `Bearer ${created.apiKey}`,
        },
        body: JSON.stringify({ query: "{ currentUser { id } }" }),
      });
      expect(rejected.status).toBe(401);
      expect(await rejected.json()).toMatchObject({
        message: "API key is revoked",
      });
    };
    expect((await graphql("{ currentUser { id } }")).data?.currentUser.id).toBe(
      body.user.id,
    );
    if (!expected.owners.length) {
      const bearer = await fetch(url + "/graphql", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: "Bearer disabled-key",
        },
        body: JSON.stringify({ query: "{ currentUser { id } }" }),
      });
      expect(bearer.status).toBe(401);
      expect(await bearer.json()).toMatchObject({
        message: "API keys are disabled",
      });
    }
    if (expected.owners.includes("User")) {
      const key = await graphql(
        'mutation { userApiKeyCreate(input: { name: "User key" }) { apiKey entity { id user { __typename  id  } } } }',
      );
      expect(key.errors).toBeUndefined();
      expect(key.data?.userApiKeyCreate.entity.user).toEqual({
        __typename: "User",
        id: body.user.id,
      });
      await verifyRevocation("User", key.data?.userApiKeyCreate);
    }
    if (expected.workspace) {
      const workspace = await graphql(
        'mutation { workspaceCreate(input: {name: "Workspace", slug: "workspace"}) {id} }',
      );
      expect(workspace.errors).toBeUndefined();
      expect(guardedHandlers.has("workspaceCreate")).toBe(true);
      const workspaceId = workspace.data?.workspaceCreate.id;
      assert(workspaceId);
      const workspaceHeaders = { "x-workspace": workspaceId };
      const workspaceRoles = await graphql(
        "{ workspaceRoles { role grantable } currentWorkspaceMember { id } }",
        {},
        workspaceHeaders,
      );
      expect(workspaceRoles.errors).toBeUndefined();
      expect(workspaceRoles.data?.workspaceRoles).toContainEqual({
        role: "OWNER",
        grantable: true,
      });
      const reassigned = await graphql(
        "mutation($id: ID!) { workspaceMemberRolesSet(id: $id, input: {roles: [OWNER]}) { id } }",
        { id: workspaceRoles.data?.currentWorkspaceMember.id },
        workspaceHeaders,
      );
      expect(reassigned.errors).toBeUndefined();
      const invited = await graphql(
        'mutation { workspaceInvitationCreate(input: {email: "invited-owner@example.test", roles: [OWNER]}) { id } }',
        {},
        workspaceHeaders,
      );
      expect(invited.errors).toBeUndefined();
      if (expected.owners.includes("WorkspaceMember")) {
        const key = await graphql(
          'mutation($id: ID!) { workspaceApiKeyCreate(input: {memberId: $id, name: "Workspace key"}) { apiKey entity { id member { __typename  id workspaceId  } } } }',
          { id: workspaceRoles.data?.currentWorkspaceMember.id },
          { "x-workspace": workspaceId },
        );
        expect(key.errors).toBeUndefined();
        expect(key.data?.workspaceApiKeyCreate.entity.member.workspaceId).toBe(
          workspaceId,
        );
        const lists = await graphql(
          "{ currentWorkspaceMember { apiKeys(first: 10) { edges { node { id } } } } workspaceApiKeys(first: 10) { edges { node { id } } } }",
          {},
          { "x-workspace": workspaceId },
        );
        expect(lists.errors).toBeUndefined();
        const expectedKeys = [
          { node: { id: key.data?.workspaceApiKeyCreate.entity.id } },
        ];
        expect(lists.data?.currentWorkspaceMember.apiKeys.edges).toEqual(
          expectedKeys,
        );
        expect(lists.data?.workspaceApiKeys.edges).toEqual(expectedKeys);
        await verifyRevocation("Workspace", key.data?.workspaceApiKeyCreate, {
          "x-workspace": workspaceId,
        });
      }
    }
    if (expected.admin) {
      await orm.em
        .fork()
        .nativeUpdate(User, body.user.id, { roles: ["admin"] });
      const roles = await graphql("{ userRoles { role grantable } }");
      expect(roles.errors).toBeUndefined();
      expect(roles.data?.userRoles).toContainEqual({
        role: "ADMIN",
        grantable: true,
      });
      const delegated = await graphql(
        'mutation { userCreate(input: {email: "delegated-admin@example.test", name: "Delegated", password: "valid-password", roles: [ADMIN]}) { id } }',
      );
      expect(delegated.errors).toBeUndefined();
      const assigned = await graphql(
        "mutation($id: ID!) { userRolesSet(id: $id, input: {roles: [ADMIN]}) { id } }",
        { id: delegated.data?.userCreate.id },
      );
      expect(assigned.errors).toBeUndefined();
      const account = await graphql(
        'mutation { systemAccountCreate(input: {name: "System", permissions: [ADMIN__USER__READ]}) {id} }',
      );
      expect(account.errors).toBeUndefined();
      if (expected.owners.includes("SystemAccount")) {
        const key = await graphql(
          'mutation($id: ID!) { systemApiKeyCreate(input: {systemAccountId: $id,name: "System key", permissions: [ADMIN__USER__READ]}) {apiKey entity {id systemAccount { __typename id }}}}',
          { id: account.data?.systemAccountCreate.id },
        );
        expect(key.errors).toBeUndefined();
        expect(key.data?.systemApiKeyCreate.entity.systemAccount).toEqual({
          __typename: "SystemAccount",
          id: account.data?.systemAccountCreate.id,
        });
        await verifyRevocation("System", key.data?.systemApiKeyCreate);
      }
      const deleted = await graphql(
        "mutation($id: ID!) { systemAccountDelete(id: $id) {id} }",
        { id: account.data?.systemAccountCreate.id },
      );
      expect(deleted.errors).toBeUndefined();
    }
    if (!expected.admin && expected.owners.includes("SystemAccount")) {
      const em = orm.em.fork();
      const account = em.create(SystemAccount, {
        name: "Provisioned machine",
        permissions: ["admin.user:read"],
      });
      const plaintext = "pre-provisioned-system-key";
      const key = em.create(SystemApiKey, {
        systemAccount: account,
        name: "Provisioned key",
        key: hashApiKey(plaintext),
        permissions: ["admin.user:read"],
      });
      await em.persist([account, key]).flush();
      const machineRequest = () =>
        fetch(url + "/graphql", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: "Bearer " + plaintext,
          },
          body: JSON.stringify({
            query:
              "query($id: ID!) { featureUser(id: $id) { id } currentAbilityRules { actions subjects } }",
            variables: { id: body.user.id },
          }),
        });
      const machine = await machineRequest();
      expect(machine.status).toBe(200);
      const result = (await machine.json()) as {
        data?: {
          featureUser: { id: string };
          currentAbilityRules: { actions: string[]; subjects: string[] }[];
        };
        errors?: unknown;
      };
      expect(result.errors).toBeUndefined();
      expect(result.data?.featureUser.id).toBe(body.user.id);
      expect(result.data?.currentAbilityRules).toContainEqual({
        actions: ["read"],
        subjects: ["User"],
      });
      await em.nativeUpdate(SystemAccount, account.id, { enabled: false });
      expect((await machineRequest()).status).toBe(401);
      await em.nativeDelete(SystemAccount, account.id);
      expect(await em.count(ApiKey, key.id)).toBe(0);
    }
    // Disabled credential tables must not leave dangling deletion triggers on identities.
    await orm.em.fork().nativeDelete(User, body.user.id);
  } finally {
    await app.close();
  }
}
