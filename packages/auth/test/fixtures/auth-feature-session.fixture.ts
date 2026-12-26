import type { MikroORM as PgliteORM } from "@mikro-orm/pglite";

import { ApiKey } from "../../src/api-key/entities/api-key.entity.js";

/**
 * Signs up a user and binds GraphQL and revocation checks to that session.
 * @param url - Listening test application.
 * @param orm - Database for verifying the persisted credential.
 * @returns Session identity and authenticated request helpers.
 */
export async function createAuthFeatureSession(url: string, orm: PgliteORM) {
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
  return { userId: body.user.id, graphql, verifyRevocation };
}
