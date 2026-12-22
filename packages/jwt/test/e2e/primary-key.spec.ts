import { MikroORM } from "@mikro-orm/core";
import { PgliteDriver } from "@mikro-orm/pglite";
import { DatabaseModule } from "@nest-boot/database";
import { Test } from "@nestjs/testing";
import { decodeProtectedHeader } from "jose";

import { JwtModule } from "../../src/jwt.module.js";
import { JwtService } from "../../src/services/jwt.service.js";

it("uses a UUIDv7 JWK identifier when signing and verifying", async () => {
  vi.stubEnv(
    "CRYPT_SECRET",
    "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_",
  );
  const app = await Test.createTestingModule({
    imports: [
      DatabaseModule.forRoot({ driver: PgliteDriver, dbName: "memory://" }),
      JwtModule.forRoot({ issuer: "https://issuer.example" }),
    ],
  }).compile();
  try {
    const orm = app.get(MikroORM);
    await orm.schema.create();
    const jwt = app.get(JwtService);
    const scope = { type: "access+jwt", audience: "api" };
    const token = await jwt.sign(
      {},
      { ...scope, subject: "user:1", expiresIn: 60 },
    );
    expect(decodeProtectedHeader(token).kid).toMatch(/^[0-9a-f-]{14}7/);
    await expect(jwt.verify(token, scope)).resolves.toMatchObject({
      sub: "user:1",
    });
  } finally {
    vi.unstubAllEnvs();
    await app.close();
  }
});
