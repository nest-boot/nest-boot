import { randomBytes } from "node:crypto";

import { MikroORM, PgliteDriver } from "@mikro-orm/pglite";
import { DatabaseModule } from "@nest-boot/database";
import { JwtModule } from "@nest-boot/jwt";
import { Test } from "@nestjs/testing";

import { AuthModule } from "../../src/auth.module.js";

it("advertises the configured JWKS path at the issuer origin without the API prefix", async () => {
  const secret = randomBytes(32).toString("hex");
  const baseURL = "https://auth.example";
  const path = "/.well-known/keys.json";
  vi.stubEnv("APP_SECRET", secret);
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
        oauthProvider: { allowedPermissions: ["workspace:read"] },
      }),
    ],
  }).compile();
  const app = module.createNestApplication();
  try {
    app.setGlobalPrefix("api", { exclude: ["/.well-known/{*path}"] });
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
    const keys = await fetch(origin + path);
    expect(await keys.json()).toEqual({ keys: expect.any(Array) });
  } finally {
    vi.unstubAllEnvs();
    await app.close();
  }
});
