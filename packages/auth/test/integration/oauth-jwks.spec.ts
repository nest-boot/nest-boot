import { randomBytes } from "node:crypto";

import { oauthProviderResourceClient } from "@better-auth/oauth-provider/resource-client";
import { MikroORM } from "@mikro-orm/core";
import { PgliteDriver } from "@mikro-orm/pglite";
import { DatabaseModule } from "@nest-boot/database";
import { JwtModule, JwtService } from "@nest-boot/jwt";
import { Test } from "@nestjs/testing";
import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";

import { jwt } from "../../src/oauth-provider/utils/jwt.util.js";

it("verifies OAuth access tokens with the local key store without fetching JWKS", async () => {
  const secret = randomBytes(32).toString("hex");
  const issuer = "https://auth.example/api/auth";
  const audience = "https://api.example/resource";
  vi.stubEnv("CRYPT_SECRET", secret);
  const module = await Test.createTestingModule({
    imports: [
      DatabaseModule.forRoot({
        driver: PgliteDriver,
        dbName: "memory://",
        entities: [],
      }),
      JwtModule.forRoot({ issuer: "https://app.example" }),
    ],
  }).compile();
  try {
    await module.init();
    await module.get(MikroORM).schema.create();
    const signer = module.get(JwtService);
    const plugin = jwt(signer);
    const auth = betterAuth({
      secret,
      baseURL: issuer,
      database: memoryAdapter({}),
      plugins: [plugin],
    });
    const iat = Math.floor(Date.now() / 1000);
    const payload = {
      iss: issuer,
      aud: audience,
      sub: "owner",
      azp: "client",
      iat,
      exp: iat + 60,
    };
    const token = await plugin.options.jwt.sign(payload, { typ: "at+jwt" });
    const readKeys = vi.spyOn(signer, "getJwks");
    const fetch = vi.fn().mockRejectedValue(new Error("Unexpected JWKS fetch"));
    vi.stubGlobal("fetch", fetch);
    const client = oauthProviderResourceClient(auth).getActions();
    const claims = await client.verifyAccessTokenRequest(
      new Request(audience, { headers: { authorization: `Bearer ${token}` } }),
      { verifyOptions: { audience, typ: "at+jwt" } },
    );
    expect(claims).toMatchObject(payload);
    expect(readKeys).toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    await module.close();
  }
});
