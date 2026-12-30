import { randomBytes } from "node:crypto";

import { MikroORM, PgliteDriver } from "@mikro-orm/pglite";
import { DatabaseModule } from "@nest-boot/database";
import { Controller, Get, Module, type Type } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import type { Auth } from "better-auth";

import { hashApiKey } from "../../src/api-key/utils/hash-api-key.util.js";
import { AuthModule } from "../../src/auth.module.js";
import { getCurrentAccessCredential } from "../../src/common/utils/get-current-access-credential.util.js";
import { AUTH_TOKEN } from "../../src/core/constants/auth.constants.js";
import { User } from "../../src/core/entities/user.entity.js";
import { AuthService } from "../../src/core/services/auth.service.js";
import { OAuthAccessToken } from "../../src/oauth-provider/entities/oauth-access-token.entity.js";
import { OAuthClient } from "../../src/oauth-provider/entities/oauth-client.entity.js";
import { OAuthConsent } from "../../src/oauth-provider/entities/oauth-consent.entity.js";
import { OAuthGrantService } from "../../src/oauth-provider/services/oauth-grant.service.js";
import { Workspace } from "../../src/workspace/entities/workspace.entity.js";
import { WorkspaceMember } from "../../src/workspace/entities/workspace-member.entity.js";

const baseURL = "https://auth.example";
const root = "/.well-known/oauth-protected-resource";

/**
 * Creates an OAuth issuer without any root resource registrations.
 * @param features - Modules that contribute protected resources.
 * @returns A Nest application ready to configure and start.
 */
async function createApp(...features: Type[]) {
  const secret = randomBytes(32).toString("hex");
  vi.stubEnv("APP_SECRET", secret);
  const module = await Test.createTestingModule({
    imports: [
      DatabaseModule.forRoot({
        driver: PgliteDriver,
        dbName: "memory://",
        entities: [],
      }),
      AuthModule.forRoot({
        baseURL,
        secret,
        features: {
          workspace: { enabled: true },
          oauthProvider: {
            enabled: true,
            allowedPermissions: ["workspace:read", "workspace:update"],
          },
        },
      }),
      ...features,
    ],
  }).compile();
  return module.createNestApplication();
}

afterEach(() => {
  vi.unstubAllEnvs();
});

it("starts an issuer with no resources and rejects unregistered targets", async () => {
  const app = await createApp();
  try {
    app.setGlobalPrefix("v1");
    await app.listen(0, "127.0.0.1");
    const origin = await app.getUrl();
    const issuer = await fetch(
      origin + "/.well-known/oauth-authorization-server/api/auth",
    );
    expect(await issuer.json()).toMatchObject({
      issuer: baseURL + "/api/auth",
    });
    expect((await fetch(origin + root)).status).toBe(404);
    expect((await fetch(origin + "/api")).status).toBe(404);
    const denied = await fetch(
      origin +
        "/api/auth/oauth2/authorize?" +
        new URLSearchParams({ resource: baseURL }).toString(),
    );
    expect(denied.status).toBe(400);
    expect(await denied.json()).toMatchObject({ error: "invalid_target" });
  } finally {
    await app.close();
  }
});

it("rejects resource paths that collide after Nest applies its prefix", async () => {
  @Module({
    imports: [
      AuthModule.forFeature({
        oauthProvider: { resources: ["/mcp", baseURL + "/api/mcp"] },
      }),
    ],
  })
  class ToolsModule {}

  const app = await createApp(ToolsModule);
  try {
    app.setGlobalPrefix("api");
    await expect(app.init()).rejects.toThrow(
      "Duplicate OAuth resource path: /api/mcp",
    );
  } finally {
    await app.close();
  }
});

it("discovers only registered feature resources behind an API prefix", async () => {
  const mcp = baseURL + "/api/mcp";
  const featureAuth = Symbol("featureAuth");
  @Module({
    imports: [
      AuthModule.forFeature({
        oauthProvider: {
          resources: [
            "/workspace/tools",
            "/standalone",
            {
              identifier: mcp,
              name: "Workspace MCP",
              allowedScopes: ["workspace:read", "offline_access"],
              accessTokenTtl: 300,
              refreshTokenTtl: 3600,
            },
          ],
        },
      }),
    ],
    providers: [{ provide: featureAuth, useExisting: AuthService }],
  })
  class ToolsModule {}

  const app = await createApp(ToolsModule);
  try {
    expect(app.get(featureAuth)).toBe(app.get(AuthService));
    app.setGlobalPrefix("api", {
      exclude: ["/.well-known/{*path}", "/standalone"],
    });
    await app.listen(0, "127.0.0.1");
    const orm = app.get(MikroORM);
    await orm.em.execute("create role anonymous");
    await orm.em.execute("create role authenticated");
    await orm.schema.create();
    const origin = await app.getUrl();
    const response = await fetch(
      origin + "/.well-known/oauth-authorization-server/api/auth",
    );
    const metadata = await response.json();
    expect(metadata).not.toHaveProperty("jwks_uri");
    expect(metadata).toMatchObject({
      issuer: baseURL + "/api/auth",
    });
    expect((await fetch(origin + root)).status).toBe(404);
    for (const route of ["/api/workspace/tools", "/standalone"]) {
      const metadata = await fetch(origin + root + route);
      expect(await metadata.json()).toMatchObject({
        resource: baseURL + route,
        scopes_supported: ["workspace:read", "workspace:update"],
      });
    }
    expect((await fetch(origin + root + "/workspace/tools")).status).toBe(404);
    const mcpMetadata = await fetch(origin + root + "/api/mcp");
    expect(await mcpMetadata.json()).toMatchObject({
      resource: mcp,
      resource_name: "Workspace MCP",
      scopes_supported: ["workspace:read"],
    });
    expect((await fetch(origin + root + "/unknown")).status).toBe(404);
    const challenge = await fetch(origin + "/api/mcp/?client=1", {
      method: "POST",
    });
    expect(challenge.status).toBe(401);
    expect(challenge.headers.get("www-authenticate")).toContain(
      baseURL + root + "/api/mcp",
    );
    expect(challenge.headers.get("www-authenticate")).toContain(
      'scope="workspace:read"',
    );
    const denied = await fetch(
      origin +
        "/api/auth/oauth2/authorize?" +
        new URLSearchParams({
          resource: mcp,
          scope: "workspace:update",
        }).toString(),
    );
    expect(denied.status).toBe(400);
    expect(await denied.json()).toMatchObject({ error: "invalid_scope" });
  } finally {
    await app.close();
  }
});

it("binds an opaque token to the same live grant over HTTP and in the worker", async () => {
  @Controller("reports")
  class ReportsController {
    @Get()
    grant() {
      return getCurrentAccessCredential();
    }
  }

  @Module({
    imports: [
      AuthModule.forFeature({
        oauthProvider: { resources: ["/reports", "/other"] },
      }),
    ],
    controllers: [ReportsController],
  })
  class ReportsModule {}

  const app = await createApp(ReportsModule);
  try {
    await app.listen(0, "127.0.0.1");
    const orm = app.get(MikroORM);
    const em = orm.em.fork();
    await em.execute("create role anonymous");
    await em.execute("create role authenticated");
    await orm.schema.create();
    const user = em.create(User, {
      name: "Reporter",
      email: "reporter@example.com",
      emailVerified: true,
    });
    const workspace = em.create(Workspace, { name: "Reports" });
    const member = em.create(WorkspaceMember, {
      name: user.name,
      user,
      workspace,
      permissions: ["workspace:read"],
    });
    const clientId = "reports-client";
    em.create(OAuthClient, {
      clientId,
      redirectUris: [baseURL + "/callback"],
    });
    await em.flush();
    const scopes = ["workspace:read"];
    const resources = [baseURL + "/reports"];
    const referenceId = member.id;
    const { adapter } = await app.get<Auth>(AUTH_TOKEN).$context;
    const consent = await adapter.create<{ id: string }>({
      model: "oauthConsent",
      data: { userId: user.id, clientId, scopes, resources, referenceId },
    });
    const issue = (audiences: string[]) =>
      adapter.create<{ id: string }>({
        model: "oauthAccessToken",
        data: {
          token: hashApiKey("reports"),
          userId: user.id,
          clientId,
          scopes,
          resources: audiences,
          referenceId,
          expiresAt: new Date(Date.now() + 60_000),
        },
      });
    await expect(issue([baseURL + "/unregistered"])).rejects.toMatchObject({
      body: { error: "invalid_grant" },
    });
    const { id } = await issue(resources);
    const grants = app.get(OAuthGrantService);
    const origin = await app.getUrl();
    const request = () =>
      fetch(origin + "/reports", {
        headers: { authorization: "Bearer oat_reports" },
      });
    const expected = {
      accessTokenId: id,
      memberId: member.id,
      clientId,
      permissions: scopes,
    };
    const response = await request();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(expected);
    expect((await grants.resolve({ id }))?.identity?.oauthGrant).toEqual(
      expected,
    );
    await expect(
      grants.resolve({
        token: hashApiKey("reports"),
        resource: baseURL + "/other",
      }),
    ).resolves.toBeNull();

    await em.nativeUpdate(WorkspaceMember, member.id, { status: "DISABLED" });
    expect((await grants.resolve({ id }))?.identity).toBeNull();
    await em.nativeUpdate(WorkspaceMember, member.id, { status: "ACTIVE" });
    await em.nativeUpdate(OAuthConsent, consent.id, {
      scopes: ["workspace:update"],
    });
    expect((await request()).status).toBe(403);
    await em.nativeDelete(OAuthConsent, consent.id);
    expect((await grants.resolve({ id }))?.identity).toBeNull();
    await em.nativeUpdate(OAuthAccessToken, id, { revoked: new Date() });
    expect((await request()).status).toBe(401);
    await expect(grants.resolve({ id })).resolves.toBeNull();
  } finally {
    await app.close();
  }
});
