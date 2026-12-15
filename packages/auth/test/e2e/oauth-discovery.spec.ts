import { randomBytes } from "node:crypto";

import { MikroORM, PgliteDriver } from "@mikro-orm/pglite";
import { DatabaseModule } from "@nest-boot/database";
import { JwtModule } from "@nest-boot/jwt";
import { Module } from "@nestjs/common";
import { Test } from "@nestjs/testing";

import { AuthModule } from "../../src/auth.module.js";
import { AuthService } from "../../src/core/services/auth.service.js";

it("discovers the application, feature resources and issuer keys behind an API prefix", async () => {
  const secret = randomBytes(32).toString("hex");
  const baseURL = "https://auth.example";
  const path = "/.well-known/keys.json";
  vi.stubEnv("APP_SECRET", secret);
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

  const module = await Test.createTestingModule({
    imports: [
      DatabaseModule.forRoot({
        driver: PgliteDriver,
        dbName: "memory://",
        entities: [],
      }),
      JwtModule.forRootAsync({ path, useFactory: () => ({ issuer: baseURL }) }),
      AuthModule.forRoot({
        baseURL,
        secret,
        features: { workspace: true, oauthProvider: true },
        oauthProvider: {
          allowedPermissions: ["workspace:read", "workspace:update"],
        },
      }),
      ToolsModule,
    ],
  }).compile();
  const app = module.createNestApplication();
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
    await orm.em.execute("grant select on jwk to anonymous");
    const origin = await app.getUrl();
    const response = await fetch(
      origin + "/.well-known/oauth-authorization-server/api/auth",
    );
    expect(await response.json()).toMatchObject({
      issuer: baseURL + "/api/auth",
      jwks_uri: baseURL + path,
    });
    const root = "/.well-known/oauth-protected-resource";
    const metadata = await fetch(origin + root);
    expect(await metadata.json()).toMatchObject({
      resource: baseURL,
      scopes_supported: ["workspace:read", "workspace:update"],
    });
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
    const keys = await fetch(origin + path);
    expect(await keys.json()).toEqual({ keys: expect.any(Array) });
  } finally {
    vi.unstubAllEnvs();
    await app.close();
  }
});
