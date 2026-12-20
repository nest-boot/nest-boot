import { MikroORM } from "@mikro-orm/core";
import { PgliteDriver } from "@mikro-orm/pglite";
import { DatabaseModule } from "@nest-boot/database";
import { Test } from "@nestjs/testing";
import { decodeProtectedHeader } from "jose";

import { JwtModule } from "../../src/jwt.module.js";
import { JwtService } from "../../src/services/jwt.service.js";

it.each([
  { type: "bigint", id: "9007199254740993" },
  { type: "text", id: "Key-AbC/42" },
] as const)(
  "preserves a $type JWK identifier when signing and verifying",
  async ({ type, id }) => {
    vi.stubEnv(
      "CRYPT_SECRET",
      "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_",
    );
    const start = (type: "bigint" | "text", id: string) =>
      Test.createTestingModule({
        imports: [
          DatabaseModule.forRoot({ driver: PgliteDriver, dbName: "memory://" }),
          JwtModule.forRoot({
            issuer: "https://issuer.example",
            primaryKey: { type, generate: () => id },
          }),
        ],
      }).compile();
    const app = await start(type, id);
    const other = await start("text", "Key-B");
    try {
      const orm = app.get(MikroORM);
      await orm.schema.create();
      const jwt = app.get(JwtService);
      const scope = { type: "access+jwt", audience: "api" };
      const token = await jwt.sign(
        {},
        { ...scope, subject: "user:1", expiresIn: 60 },
      );
      expect(decodeProtectedHeader(token).kid).toBe(id);
      await expect(jwt.verify(token, scope)).resolves.toMatchObject({
        sub: "user:1",
      });
    } finally {
      vi.unstubAllEnvs();
      await other.close();
      await app.close();
    }
  },
);
