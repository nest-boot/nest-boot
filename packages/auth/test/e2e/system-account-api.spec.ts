import assert from "node:assert/strict";

import { MikroORM } from "@mikro-orm/core";
import { type MikroORM as PgliteORM, PgliteDriver } from "@mikro-orm/pglite";
import { DatabaseModule } from "@nest-boot/database";
import { GraphQLModule } from "@nest-boot/graphql";
import { HashService } from "@nest-boot/hash";
import { Mailer } from "@nest-boot/mailer";
import { type INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";

import { ApiKey } from "../../src/api-key/entities/api-key.entity.js";
import { SystemAccount } from "../../src/api-key/entities/system-account.entity.js";
import { SystemApiKey } from "../../src/api-key/entities/system-api-key.entity.js";
import { UserApiKey } from "../../src/api-key/entities/user-api-key.entity.js";
import { AuthModule } from "../../src/auth.module.js";
import { User } from "../../src/core/entities/user.entity.js";
import { Workspace } from "../../src/workspace/entities/workspace.entity.js";
import { withAuthTestFeatures } from "../fixtures/enabled-auth-features.fixture.js";

interface GraphQLResult {
  data?: Record<string, any>;
  errors?: { message: string; extensions: { code?: string } }[];
}

/**
 * Requires a successful GraphQL payload before inspecting its selected fields.
 * @param result - Parsed GraphQL response.
 * @returns Data selected by the request.
 */
function data(result: GraphQLResult): NonNullable<GraphQLResult["data"]> {
  assert.equal(result.errors, undefined);
  assert(result.data);
  return result.data;
}

describe("system-account GraphQL lifecycle over HTTP", () => {
  let app: INestApplication;
  let orm: PgliteORM;
  let baseURL: string;
  let cookies: string;
  let ordinaryCookies: string;
  let workspaceId: string;
  let blockedCreationField: string | undefined;

  const graphql = async (
    query: string,
    variables: Record<string, unknown> = {},
    credential: string = cookies,
    bearer = false,
    selectedWorkspaceId?: string,
  ): Promise<GraphQLResult> => {
    const response = await fetch(baseURL + "/graphql", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(selectedWorkspaceId ? { "x-workspace": selectedWorkspaceId } : {}),
        ...(credential
          ? bearer
            ? { authorization: `Bearer ${credential}` }
            : { cookie: credential }
          : {}),
      },
      body: JSON.stringify({ query, variables }),
    });
    return await (response.json() as Promise<GraphQLResult>);
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [
        DatabaseModule.forRoot({
          driver: PgliteDriver,
          dbName: "memory://",
          entities: [],
        }),
        GraphQLModule.forRoot({ autoSchemaFile: true }),
        AuthModule.forRoot(
          withAuthTestFeatures({
            features: {
              workspace: { enabled: true },
              user: {
                adminRoles: ["admin", "key-reader"],
                roles: { "key-reader": ["admin.system-account-api-key:read"] },
              },
            },
            secret:
              "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_",
            baseURL: "http://localhost:3000",
            buildAbility: ({ builder: { cannot } }) => {
              if (blockedCreationField) {
                cannot("write", SystemApiKey, [blockedCreationField]);
              }
            },
            emailAndPassword: { requireEmailVerification: false },
          }),
        ),
      ],
    })
      .overrideProvider(HashService)
      .useValue({
        hash: (value: string) => Promise.resolve("hashed:" + value),
        verify: (hash: string, value: string) =>
          Promise.resolve(hash === "hashed:" + value),
      })
      .overrideProvider(Mailer)
      .useValue({
        close: () => undefined,
        sendMail: () => Promise.resolve(undefined),
      })
      .compile();
    app = module.createNestApplication();
    await app.init();
    orm = app.get<PgliteORM>(MikroORM);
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
    await app.listen(0, "127.0.0.1");
    baseURL = await app.getUrl();
    const signup = async (email: string) => {
      const response = await fetch(baseURL + "/api/auth/sign-up/email", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
        },
        body: JSON.stringify({
          name: email,
          email,
          password: "valid-password",
        }),
      });
      expect(response.ok).toBe(true);
      return {
        cookies: response.headers
          .getSetCookie()
          .map((cookie) => cookie.split(";")[0])
          .join("; "),
        body: (await response.json()) as { user: { id: string } },
      };
    };
    const administrator = await signup("administrator@example.test");
    cookies = administrator.cookies;
    await orm.em
      .fork()
      .nativeUpdate(User, administrator.body.user.id, { roles: ["admin"] });
    ordinaryCookies = (await signup("ordinary@example.test")).cookies;
    const workspace = orm.em.fork().create(Workspace, {
      name: "Unjoined workspace",
      slug: "unjoined-workspace",
    });
    await orm.em.fork().persist(workspace).flush();
    workspaceId = workspace.id;
  });
  afterAll(async () => {
    await app?.close();
  });

  it.each([undefined, null])(
    "creates a system key and its account with an omitted/null owner (%s)",
    async (systemAccountId) => {
      const name = crypto.randomUUID();
      const result = data(
        await graphql(
          "mutation($input: SystemApiKeyCreateInput!) { systemApiKeyCreate(input: $input) { entity { id systemAccount { id name permissions } } } }",
          {
            input: {
              name,
              systemAccountId,
              permissions: ["ADMIN__USER__READ"],
            },
          },
        ),
      ).systemApiKeyCreate.entity;
      expect(result.systemAccount).toMatchObject({
        name,
        permissions: ["ADMIN__USER__READ"],
      });
      expect(await orm.em.fork().count(SystemAccount, { name })).toBe(1);
      await graphql(
        "mutation($id: ID!) { systemAccountDelete(id: $id) { id } }",
        { id: result.systemAccount.id },
      );
    },
  );

  it("rolls back automatic account creation on a denied field and retries without an orphan", async () => {
    const name = crypto.randomUUID();
    blockedCreationField = "prefix";
    try {
      const query =
        "mutation($input: SystemApiKeyCreateInput!) { systemApiKeyCreate(input: $input) { entity { id systemAccount { id } } } }";
      const denied = await graphql(query, {
        input: { name, prefix: "denied_", permissions: ["ADMIN__USER__READ"] },
      });
      expect(denied.errors?.[0]?.extensions.code).toBe("FORBIDDEN");
      expect(await orm.em.fork().count(SystemAccount, { name })).toBe(0);
      expect(await orm.em.fork().count(ApiKey, { name })).toBe(0);
      const created = data(
        await graphql(query, {
          input: { name, permissions: ["ADMIN__USER__READ"] },
        }),
      ).systemApiKeyCreate.entity;
      expect(await orm.em.fork().count(SystemAccount, { name })).toBe(1);
      await graphql(
        "mutation($id: ID!) { systemAccountDelete(id: $id) { id } }",
        { id: created.systemAccount.id },
      );
    } finally {
      blockedCreationField = undefined;
    }
  });

  it("creates a workspace service member and its key from one GraphQL input", async () => {
    const workspace = data(
      await graphql(
        'mutation { workspaceCreate(input: {name: "Atomic GraphQL", slug: "atomic-graphql"}) { id } }',
      ),
    ).workspaceCreate.id;
    const result = data(
      await graphql(
        'mutation { workspaceApiKeyCreate(input: {name: "Atomic member", permissions: [WORKSPACE__READ]}) { entity { id lastModifiedAt createdBy { id type } lastModifiedBy { id type } revokedBy { id } member { id type name roles permissions workspaceId } } } }',
        {},
        cookies,
        false,
        workspace,
      ),
    ).workspaceApiKeyCreate.entity;
    expect(result.member).toMatchObject({
      type: "SERVICE_ACCOUNT",
      name: "Atomic member",
      roles: [],
      permissions: ["WORKSPACE__READ"],
      workspaceId: workspace,
    });
    expect(result.createdBy).toMatchObject({
      id: expect.any(String),
      type: "USER",
    });
    expect(result.lastModifiedBy).toEqual(result.createdBy);
    expect(result.lastModifiedAt).toEqual(expect.any(String));
    expect(result.revokedBy).toBeNull();
    const revokedWorkspaceKey = data(
      await graphql(
        "mutation($id: ID!) { workspaceApiKeyRevoke(id: $id) { id revokedAt revokedBy { id type } } }",
        { id: result.id },
        cookies,
        false,
        workspace,
      ),
    ).workspaceApiKeyRevoke;
    expect(revokedWorkspaceKey.revokedAt).toEqual(expect.any(String));
    expect(revokedWorkspaceKey.revokedBy).toEqual(result.createdBy);
    const rejectedWorkspaceUpdate = await graphql(
      'mutation($id: ID!) { workspaceApiKeyUpdate(id: $id, input: {name: "Immutable"}) { id } }',
      { id: result.id },
      cookies,
      false,
      workspace,
    );
    expect(rejectedWorkspaceUpdate.errors?.[0]?.message).toBe(
      "API key is revoked",
    );
    await graphql(
      "mutation($id: ID!) { workspaceDelete(id: $id) { id } }",
      { id: workspace },
      cookies,
      false,
      workspace,
    );
  });

  it("requires a human administrator session and rejects unauthenticated callers", async () => {
    const mutation =
      'mutation { systemAccountCreate(input: {name: "Denied"}) { id } }';
    expect((await graphql(mutation, {}, "")).errors?.[0]?.extensions.code).toBe(
      "UNAUTHORIZED",
    );
    expect(
      (await graphql(mutation, {}, ordinaryCookies)).errors?.[0]?.extensions
        .code,
    ).toBe("FORBIDDEN");
  });

  it("returns administrator-scoped permission choices without granting catalog access to ordinary sessions", async () => {
    const query =
      "{ systemAccountPermissions { permission default grantable } }";
    expect(data(await graphql(query)).systemAccountPermissions).toEqual(
      expect.arrayContaining([
        { permission: "ADMIN__USER__READ", default: false, grantable: true },
        {
          permission: "ADMIN__WORKSPACE__READ",
          default: false,
          grantable: true,
        },
      ]),
    );
    expect(
      (await graphql(query, {}, ordinaryCookies)).errors?.[0]?.extensions.code,
    ).toBe("FORBIDDEN");
  });

  it("lists system keys across accounts while keeping other owner kinds and credentials outside the result", async () => {
    const first = data(
      await graphql(
        'mutation { systemAccountCreate(input: {name: "First global", permissions: [ADMIN__USER__READ]}) { id } }',
      ),
    ).systemAccountCreate.id;
    const second = data(
      await graphql(
        'mutation { systemAccountCreate(input: {name: "Second global", permissions: [ADMIN__USER__READ]}) { id } }',
      ),
    ).systemAccountCreate.id;
    try {
      const ids: string[] = [];
      for (const owner of [first, second]) {
        const result = await graphql(
          'mutation($id: ID!) { systemApiKeyCreate(input: {systemAccountId: $id,name: "Global list", permissions: [ADMIN__USER__READ]}) { entity { id } } }',
          { id: owner },
        );
        ids.push(data(result).systemApiKeyCreate.entity.id);
      }
      const em = orm.em.fork();
      const admin = await em.findOneOrFail(User, {
        email: "administrator@example.test",
      });
      const unrelated = em.create(UserApiKey, {
        name: "Global list",
        user: admin,
        key: "unrelated-user-credential",
      });
      await em.persist(unrelated).flush();
      try {
        const query =
          '{ systemApiKeys(first: 1, filter: { name: "Global list" }) { edges { node { id systemAccount { __typename  id name  } } } pageInfo { hasNextPage endCursor } } systemApiKeyPermissions { permission grantable default } }';
        const result = data(await graphql(query));
        expect(
          result.systemApiKeys.edges[0].node.systemAccount.__typename,
        ).toBe("SystemAccount");
        expect([first, second]).toContain(
          result.systemApiKeys.edges[0].node.systemAccount.id,
        );
        const userOwner = data(
          await graphql(
            "query($id: ID!) { currentUser { apiKey(id: $id) { user { __typename  id  } } } }",
            { id: unrelated.id },
          ),
        );
        expect(userOwner.currentUser.apiKey.user).toEqual({
          __typename: "User",
          id: admin.id,
        });
        const choicesQuery =
          "query($id: ID!) { systemApiKeyPermissions(apiKeyId: $id) { permission grantable default } }";
        const choices = data(
          await graphql(choicesQuery, { id: ids[0] }),
        ).systemApiKeyPermissions;
        expect(
          choices.find(
            (option: { permission: string }) =>
              option.permission === "ADMIN__USER__READ",
          ).grantable,
        ).toBe(true);
        expect(
          choices.find(
            (option: { permission: string }) =>
              option.permission === "ADMIN__WORKSPACE__READ",
          ).grantable,
        ).toBe(false);
        expect(
          (await graphql(choicesQuery, { id: unrelated.id })).errors?.[0]
            ?.message,
        ).toMatch(/not found/i);
        expect(
          (
            await graphql(
              "query($account: ID!, $key: ID!) { systemApiKeyPermissions(systemAccountId: $account, apiKeyId: $key) { permission } }",
              { account: first, key: ids[0] },
            )
          ).errors?.[0]?.message,
        ).toMatch(/not both/i);
        expect(result.systemApiKeys.pageInfo.hasNextPage).toBe(true);
        const after = result.systemApiKeys.pageInfo.endCursor;
        const next = data(
          await graphql(
            'query($after: String) { systemApiKeys(first: 1, after: $after, filter: { name: "Global list" }) { edges { node { id } } } }',
            { after },
          ),
        );
        expect(
          [
            result.systemApiKeys.edges[0].node.id,
            next.systemApiKeys.edges[0].node.id,
          ].sort(),
        ).toEqual(ids.sort());
        expect(
          result.systemApiKeyPermissions.some(
            (option: { permission: string; grantable: boolean }) =>
              option.permission === "ADMIN__USER__READ" && option.grantable,
          ),
        ).toBe(true);
        expect(
          (await graphql(query, {}, ordinaryCookies)).errors?.[0]?.extensions
            .code,
        ).toBe("FORBIDDEN");
        const ordinary = await em.findOneOrFail(User, {
          email: "ordinary@example.test",
        });
        await em.nativeUpdate(User, ordinary.id, { roles: ["key-reader"] });
        try {
          const readOnly = data(await graphql(query, {}, ordinaryCookies));
          expect(readOnly.systemApiKeys.pageInfo.hasNextPage).toBe(true);
          expect(readOnly.systemApiKeys.edges[0].node.systemAccount).toBeNull();
          expect(
            data(
              await graphql(choicesQuery, { id: ids[0] }, ordinaryCookies),
            ).systemApiKeyPermissions.every(
              (option: { grantable: boolean }) => !option.grantable,
            ),
          ).toBe(true);
          expect(
            readOnly.systemApiKeyPermissions.every(
              (option: { grantable: boolean }) => !option.grantable,
            ),
          ).toBe(true);
          for (const denied of [
            "{ systemAccounts(first: 1) { edges { node { id } } } }",
            'mutation { systemAccountCreate(input: { name: "Denied" }) { id } }',
            'mutation($id: ID!) { systemApiKeyCreate(input: {systemAccountId: $id,name: "Denied"}) { entity { id } } }',
          ]) {
            expect(
              (await graphql(denied, { id: first }, ordinaryCookies))
                .errors?.[0]?.extensions.code,
            ).toBe("FORBIDDEN");
          }
        } finally {
          await em.nativeUpdate(User, ordinary.id, { roles: ["user"] });
        }
      } finally {
        await orm.em.fork().nativeDelete(ApiKey, unrelated.id);
      }
    } finally {
      for (const id of [first, second]) {
        await graphql(
          "mutation($id: ID!) { systemAccountDelete(id: $id) { id } }",
          { id },
        );
      }
    }
  });

  it("cascades system key deletion after account deletion and rejects authentication", async () => {
    const accountId = data(
      await graphql(
        'mutation { systemAccountCreate(input: {name: "Cascade owner", permissions: [ADMIN__USER__READ]}) {id} }',
      ),
    ).systemAccountCreate.id;
    const issued: { apiKey: string; entity: { id: string } } = data(
      await graphql(
        'mutation($id: ID!) { systemApiKeyCreate(input: {systemAccountId: $id,name: "Cascade credential", permissions: [ADMIN__USER__READ]}) {apiKey entity {id}} }',
        { id: accountId },
      ),
    ).systemApiKeyCreate;
    data(
      await graphql(
        "mutation($id: ID!) { systemAccountDelete(id: $id) {id} }",
        { id: accountId },
      ),
    );
    const lookup = data(
      await graphql(
        'query($id: ID!) { systemApiKey(id: $id) {id} systemApiKeys(first: 10, filter: {name: "Cascade credential"}) {edges {node {id}}} }',
        { id: issued.entity.id },
      ),
    );
    expect(lookup.systemApiKey).toBeNull();
    expect(lookup.systemApiKeys.edges).toEqual([]);
    const permissionsLookup = await graphql(
      "query($id: ID!) { systemApiKeyPermissions(apiKeyId: $id) {grantable} }",
      { id: issued.entity.id },
    );
    expect(permissionsLookup.errors?.[0]?.message).toMatch(/not found/i);
    const response = await fetch(baseURL + "/graphql", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${issued.apiKey}`,
      },
      body: JSON.stringify({
        query: "{ users(first: 1) { edges { node { id } } } }",
      }),
    });
    expect(response.status).toBe(401);
    expect(await orm.em.fork().count(ApiKey, issued.entity.id)).toBe(0);
  });

  it("creates, manages, uses and revokes independent credentials over HTTP", async () => {
    const account = await graphql(
      'mutation { systemAccountCreate(input: {name: "Integration", permissions: [ADMIN__USER__READ, ADMIN__WORKSPACE__READ]}) { id name enabled createdById permissions } }',
    );
    expect(account.errors).toBeUndefined();
    const accountId: string = data(account).systemAccountCreate.id;
    expect(data(account).systemAccountCreate).toMatchObject({
      name: "Integration",
      enabled: true,
      createdById: expect.any(String),
      permissions: ["ADMIN__USER__READ", "ADMIN__WORKSPACE__READ"],
    });
    const key = await graphql(
      'mutation($id: ID!) { systemApiKeyCreate(input: {systemAccountId: $id,name: "Deployment", permissions: [ADMIN__USER__READ, ADMIN__WORKSPACE__READ]}) { apiKey entity { id name lastModifiedAt createdBy { id } lastModifiedBy { id } revokedBy { id } } } }',
      { id: accountId },
    );
    expect(key.errors).toBeUndefined();
    const keyId: string = data(key).systemApiKeyCreate.entity.id;
    const creatorId: string = data(key).systemApiKeyCreate.entity.createdBy.id;
    expect(data(key).systemApiKeyCreate.entity).toMatchObject({
      lastModifiedAt: expect.any(String),
      createdBy: { id: expect.any(String) },
      lastModifiedBy: { id: creatorId },
      revokedBy: null,
    });
    const plaintext: string = data(key).systemApiKeyCreate.apiKey;
    expect(plaintext).toMatch(/^sys_[A-Za-z0-9_-]{64}$/u);
    const stored = await orm.em
      .fork()
      .findOneOrFail(ApiKey, keyId, { populate: ["key"] });
    expect(stored.key).not.toBe(plaintext);
    expect(stored.key).toMatch(/^[A-Za-z0-9_-]{43}$/u);

    const result = await graphql(
      "query($id: ID!, $key: ID!, $filter: SystemApiKeyFilter) { systemAccounts(first: 10) { edges { node { id } } } systemAccount(id: $id) { id apiKeyPermissions { permission grantable default } apiKeys(first: 10, filter: $filter) { edges { node { id name createdBy { id } } } } } systemApiKey(id: $key) { id name } }",
      { id: accountId, key: keyId, filter: { created_by_id: creatorId } },
    );
    expect(result.errors).toBeUndefined();
    expect(data(result).systemAccounts.edges.length).toBe(1);
    expect(
      data(result)
        .systemAccount.apiKeyPermissions.filter(
          (item: { grantable: boolean }) => item.grantable,
        )
        .map((item: { permission: string }) => item.permission)
        .sort(),
    ).toEqual(["ADMIN__USER__READ", "ADMIN__WORKSPACE__READ"]);
    expect(data(result).systemAccount.apiKeys.edges[0].node.id).toBe(keyId);
    expect(data(result).systemAccount.apiKeys.edges[0].node.createdBy).toEqual({
      id: creatorId,
    });
    expect(JSON.stringify(result)).not.toContain(plaintext);
    const systemKeyFields = data(
      await graphql('{ __type(name: "SystemApiKey") { fields { name } } }'),
    ).__type.fields.map((field: { name: string }) => field.name);
    expect(systemKeyFields).not.toContain("key");
    expect(systemKeyFields).not.toContain("createdById");

    const access = await graphql(
      "query($id: ID!) { users(first: 10) { edges { node { id } } } usersCount { count precision } workspaces(first: 10) { edges { node { id } } } workspacesCount { count precision } platformWorkspace(id: $id) { id } }",
      { id: workspaceId },
      plaintext,
      true,
    );
    expect(access.errors).toBeUndefined();
    expect(data(access).users.edges.length).toBe(2);
    expect(data(access).usersCount).toEqual({ count: 2, precision: "EXACT" });
    expect(data(access).workspacesCount).toEqual({
      count: data(access).workspaces.edges.length,
      precision: "EXACT",
    });
    expect(data(access).platformWorkspace.id).toBe(workspaceId);
    expect(
      data(await graphql("{ currentUser { id } }", {}, plaintext, true))
        .currentUser,
    ).toBeNull();
    const denied = await graphql(
      'mutation { systemAccountCreate(input: {name: "Escalation"}) { id } }',
      {},
      plaintext,
      true,
    );
    expect(denied.errors?.[0]?.extensions.code).toBe("FORBIDDEN");

    const changed = await graphql(
      'mutation($id: ID!) { systemApiKeyUpdate(id: $id, input: {name: "Renamed", permissions: [ADMIN__USER__READ]}) { id name permissions } }',
      { id: keyId },
    );
    expect(changed.errors).toBeUndefined();
    expect(data(changed).systemApiKeyUpdate.name).toBe("Renamed");
    const readOnly = await graphql(
      "{ workspaces(first: 1) { edges { node { id } } } }",
      {},
      plaintext,
      true,
    );
    expect(readOnly.errors?.[0]?.extensions.code).toBe("FORBIDDEN");
    const deniedCount = await graphql(
      "{ workspacesCount { count } }",
      {},
      plaintext,
      true,
    );
    expect(deniedCount.errors?.[0]?.extensions.code).toBe("FORBIDDEN");
    const disabled = await graphql(
      "mutation($id: ID!) { systemAccountUpdate(id: $id, input: {enabled: false}) { id enabled } }",
      { id: accountId },
    );
    expect(disabled.errors).toBeUndefined();
    const response = await fetch(baseURL + "/graphql", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${plaintext}`,
      },
      body: JSON.stringify({
        query: "{ users(first: 1) { edges { node { id } } } }",
      }),
    });
    expect(response.status).toBe(401);

    const revoked = await graphql(
      "mutation($id: ID!) { systemApiKeyRevoke(id: $id) { id revokedAt lastModifiedAt revokedBy { id } lastModifiedBy { id } } }",
      { id: keyId },
    );
    expect(revoked.errors).toBeUndefined();
    expect(data(revoked).systemApiKeyRevoke).toMatchObject({
      id: keyId,
      revokedAt: expect.any(String),
      lastModifiedAt: expect.any(String),
      revokedBy: { id: creatorId },
      lastModifiedBy: { id: creatorId },
    });
    const editAfterRevoke = await graphql(
      'mutation($id: ID!) { systemApiKeyUpdate(id: $id, input: {name: "Denied"}) { id } }',
      { id: keyId },
    );
    expect(editAfterRevoke.errors?.[0]?.message).toBe("API key is revoked");
    expect(await orm.em.fork().count(ApiKey, keyId)).toBe(1);
    const deletedAccount = await graphql(
      "mutation($id: ID!) { systemAccountDelete(id: $id) { id } }",
      { id: accountId },
    );
    expect(deletedAccount.errors).toBeUndefined();
    expect(data(deletedAccount).systemAccountDelete.id).toBe(accountId);
    expect(await orm.em.fork().count(ApiKey, keyId)).toBe(0);
  });

  it("tracks user and workspace API key audit actors, filters, SET NULL on actor deletion, and post-revoke immutability", async () => {
    const me = data(await graphql("{ currentUser { id } }")).currentUser;

    // 1. UserApiKey audit lifecycle, filters, and post-revoke read-only enforcement
    const createdUserKey = data(
      await graphql(
        'mutation { userApiKeyCreate(input: { name: "Personal CLI", permissions: [ADMIN__USER__READ] }) { entity { id name lastModifiedAt createdBy { id } lastModifiedBy { id } revokedBy { id } } } }',
      ),
    ).userApiKeyCreate.entity;
    expect(createdUserKey).toMatchObject({
      name: "Personal CLI",
      lastModifiedAt: expect.any(String),
      createdBy: { id: me.id },
      lastModifiedBy: { id: me.id },
      revokedBy: null,
    });

    const updatedUserKey = data(
      await graphql(
        'mutation($id: ID!) { userApiKeyUpdate(id: $id, input: { name: "Personal CLI v2" }) { id name lastModifiedAt lastModifiedBy { id } } }',
        { id: createdUserKey.id },
      ),
    ).userApiKeyUpdate;
    expect(updatedUserKey).toMatchObject({
      id: createdUserKey.id,
      name: "Personal CLI v2",
      lastModifiedBy: { id: me.id },
    });

    const revokedUserKey = data(
      await graphql(
        "mutation($id: ID!) { userApiKeyRevoke(id: $id) { id revokedAt lastModifiedAt revokedBy { id } lastModifiedBy { id } } }",
        { id: createdUserKey.id },
      ),
    ).userApiKeyRevoke;
    expect(revokedUserKey).toMatchObject({
      id: createdUserKey.id,
      revokedAt: expect.any(String),
      revokedBy: { id: me.id },
      lastModifiedBy: { id: me.id },
    });

    const filteredUserKeys = data(
      await graphql(
        "query($filter: UserApiKeyFilter) { currentUser { apiKeys(first: 10, filter: $filter, orderBy: { field: LAST_MODIFIED_AT, direction: DESC }) { edges { node { id } } } } }",
        {
          filter: {
            created_by_id: me.id,
            last_modified_by_id: me.id,
            revoked_by_id: me.id,
          },
        },
      ),
    ).currentUser.apiKeys.edges;
    expect(
      filteredUserKeys.some(
        (edge: { node: { id: string } }) => edge.node.id === createdUserKey.id,
      ),
    ).toBe(true);

    const postRevokeUserEdit = await graphql(
      'mutation($id: ID!) { userApiKeyUpdate(id: $id, input: { name: "Forbidden" }) { id } }',
      { id: createdUserKey.id },
    );
    expect(postRevokeUserEdit.errors?.[0]?.message).toBe("API key is revoked");

    // 2. WorkspaceApiKey audit lifecycle with USER and SERVICE_ACCOUNT member actors + ON DELETE SET NULL
    const ws = data(
      await graphql(
        'mutation { workspaceCreate(input: { name: "Audit Workspace", slug: "audit-workspace" }) { id } }',
      ),
    ).workspaceCreate;

    const ownerMember = data(
      await graphql(
        "{ currentWorkspaceMember { id type } }",
        {},
        cookies,
        false,
        ws.id,
      ),
    ).currentWorkspaceMember;
    expect(ownerMember.type).toBe("USER");

    // Create a SERVICE_ACCOUNT member + initial key capable of managing workspace API keys
    const botSetup = data(
      await graphql(
        'mutation { workspaceApiKeyCreate(input: { name: "Deploy Bot", permissions: [WORKSPACE_API_KEY__READ, WORKSPACE_API_KEY__WRITE, WORKSPACE_MEMBER__READ, WORKSPACE_MEMBER__WRITE] }) { apiKey entity { id member { id type } createdBy { id type } lastModifiedBy { id type } revokedBy { id } } } }',
        {},
        cookies,
        false,
        ws.id,
      ),
    ).workspaceApiKeyCreate;
    const botMemberId: string = botSetup.entity.member.id;
    expect(botSetup.entity).toMatchObject({
      member: { id: botMemberId, type: "SERVICE_ACCOUNT" },
      createdBy: { id: ownerMember.id, type: "USER" },
      lastModifiedBy: { id: ownerMember.id, type: "USER" },
      revokedBy: null,
    });

    // Create a temporary secondary SERVICE_ACCOUNT actor that will issue, modify, and revoke a key on the primary owner member, then be deleted
    const tempBot = data(
      await graphql(
        'mutation { workspaceApiKeyCreate(input: { name: "Temp Manager Bot", permissions: [WORKSPACE_API_KEY__READ, WORKSPACE_API_KEY__WRITE, WORKSPACE_MEMBER__READ, WORKSPACE_MEMBER__WRITE] }) { apiKey entity { id member { id type } } } }',
        {},
        cookies,
        false,
        ws.id,
      ),
    ).workspaceApiKeyCreate;
    const tempBotMemberId: string = tempBot.entity.member.id;
    const tempBotToken: string = tempBot.apiKey;

    const issuedByBot = data(
      await graphql(
        'mutation($memberId: ID!) { workspaceApiKeyCreate(input: { memberId: $memberId, name: "Bot-Managed Key", permissions: [WORKSPACE_MEMBER__READ] }) { entity { id lastModifiedAt createdBy { id type } lastModifiedBy { id type } revokedBy { id } } } }',
        { memberId: botMemberId },
        tempBotToken,
        true,
        ws.id,
      ),
    ).workspaceApiKeyCreate.entity;
    expect(issuedByBot).toMatchObject({
      lastModifiedAt: expect.any(String),
      createdBy: { id: tempBotMemberId, type: "SERVICE_ACCOUNT" },
      lastModifiedBy: { id: tempBotMemberId, type: "SERVICE_ACCOUNT" },
      revokedBy: null,
    });

    const updatedByBot = data(
      await graphql(
        'mutation($id: ID!) { workspaceApiKeyUpdate(id: $id, input: { name: "Bot-Managed Key v2" }) { id name lastModifiedBy { id type } } }',
        { id: issuedByBot.id },
        tempBotToken,
        true,
        ws.id,
      ),
    ).workspaceApiKeyUpdate;
    expect(updatedByBot).toMatchObject({
      id: issuedByBot.id,
      name: "Bot-Managed Key v2",
      lastModifiedBy: { id: tempBotMemberId, type: "SERVICE_ACCOUNT" },
    });

    const revokedByBot = data(
      await graphql(
        "mutation($id: ID!) { workspaceApiKeyRevoke(id: $id) { id revokedAt revokedBy { id type } lastModifiedBy { id type } } }",
        { id: issuedByBot.id },
        tempBotToken,
        true,
        ws.id,
      ),
    ).workspaceApiKeyRevoke;
    expect(revokedByBot).toMatchObject({
      id: issuedByBot.id,
      revokedAt: expect.any(String),
      revokedBy: { id: tempBotMemberId, type: "SERVICE_ACCOUNT" },
      lastModifiedBy: { id: tempBotMemberId, type: "SERVICE_ACCOUNT" },
    });

    const postRevokeWsEdit = await graphql(
      'mutation($id: ID!) { workspaceApiKeyUpdate(id: $id, input: { name: "Forbidden" }) { id } }',
      { id: issuedByBot.id },
      cookies,
      false,
      ws.id,
    );
    expect(postRevokeWsEdit.errors?.[0]?.message).toBe("API key is revoked");

    const filteredWsKeys = data(
      await graphql(
        "query($filter: WorkspaceApiKeyFilter) { workspaceApiKeys(first: 10, filter: $filter, orderBy: { field: LAST_MODIFIED_AT, direction: DESC }) { edges { node { id } } } }",
        {
          filter: {
            created_by_id: tempBotMemberId,
            last_modified_by_id: tempBotMemberId,
            revoked_by_id: tempBotMemberId,
          },
        },
        cookies,
        false,
        ws.id,
      ),
    ).workspaceApiKeys.edges;
    expect(filteredWsKeys).toEqual([{ node: { id: issuedByBot.id } }]);

    // Removing the non-owner actor member cascades tempBot's own key, but SET NULLs audit references on botMember's key
    const removedActor = await graphql(
      "mutation($id: ID!) { workspaceMemberRemove(id: $id) { id } }",
      { id: tempBotMemberId },
      cookies,
      false,
      ws.id,
    );
    expect(removedActor.errors).toBeUndefined();
    expect(await orm.em.fork().count(ApiKey, tempBot.entity.id)).toBe(0);

    const survivingKey = data(
      await graphql(
        "query($id: ID!) { currentWorkspace { apiKey(id: $id) { id name revokedAt lastModifiedAt member { id } createdBy { id } lastModifiedBy { id } revokedBy { id } } } }",
        { id: issuedByBot.id },
        cookies,
        false,
        ws.id,
      ),
    ).currentWorkspace.apiKey;
    expect(survivingKey).toEqual({
      id: issuedByBot.id,
      name: "Bot-Managed Key v2",
      revokedAt: revokedByBot.revokedAt,
      lastModifiedAt: expect.any(String),
      member: { id: botMemberId },
      createdBy: null,
      lastModifiedBy: null,
      revokedBy: null,
    });
  });
});
