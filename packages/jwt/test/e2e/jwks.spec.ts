import { EntityManager, MikroORM } from "@mikro-orm/core";
import { type MikroORM as PgliteORM, PgliteDriver } from "@mikro-orm/pglite";
import { IS_PUBLIC_KEY, Public } from "@nest-boot/common";
import { ConfigService } from "@nest-boot/config";
import { CryptModule, CryptService } from "@nest-boot/crypt";
import { DatabaseModule } from "@nest-boot/database";
import {
  type ArgumentsHost,
  type CallHandler,
  type CanActivate,
  Catch,
  Controller,
  type ExceptionFilter,
  type ExecutionContext,
  Get,
  type INestApplication,
  Injectable,
  Module,
  type NestInterceptor,
  type PipeTransform,
  SetMetadata,
  UnauthorizedException,
  UseFilters,
  UseGuards,
  UseInterceptors,
  UsePipes,
  VersioningType,
} from "@nestjs/common";
import { APP_GUARD, HttpAdapterHost, Reflector } from "@nestjs/core";
import { Test, type TestingModule } from "@nestjs/testing";
import { decodeJwt, decodeProtectedHeader } from "jose";
import { type Observable } from "rxjs";

import { createConfigStub } from "../../../config/test/fixtures/create-config-stub.mjs";
import { Jwk } from "../../src/entities/jwk.entity.js";
import type { JwtModuleExtrasOptions } from "../../src/interfaces/jwt-module-extras-options.interface.js";
import type { JwtModuleOptions } from "../../src/interfaces/jwt-module-options.interface.js";
import { JwtModule } from "../../src/jwt.module.js";
import { JwkRepository } from "../../src/repositories/jwk.repository.js";
import { JwtService } from "../../src/services/jwt.service.js";

class CustomJwksException extends Error {}

@Injectable()
class InjectableJwksGuard implements CanActivate {
  constructor(private readonly httpAdapterHost: HttpAdapterHost) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context
      .switchToHttp()
      .getRequest<{ headers: Record<string, string | undefined> }>();
    if (req.headers["x-trigger-filter"] === "1") {
      throw new CustomJwksException(
        this.httpAdapterHost.httpAdapter.getRequestUrl(req),
      );
    }
    return req.headers["x-deny-jwks"] !== "1";
  }
}

@Injectable()
class InjectableJwksInterceptor implements NestInterceptor {
  constructor(private readonly httpAdapterHost: HttpAdapterHost) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    this.httpAdapterHost.httpAdapter.setHeader(
      context.switchToHttp().getResponse(),
      "x-jwks-path",
      this.httpAdapterHost.httpAdapter.getRequestUrl(
        context.switchToHttp().getRequest(),
      ),
    );
    return next.handle();
  }
}

let pipeJwtService: JwtService | undefined;

@Injectable()
class InjectableJwksPipe implements PipeTransform {
  constructor(jwtService: JwtService) {
    pipeJwtService = jwtService;
  }

  transform(value: unknown): unknown {
    return value;
  }
}

@Catch(CustomJwksException)
@Injectable()
class InjectableJwksFilter implements ExceptionFilter {
  constructor(private readonly httpAdapterHost: HttpAdapterHost) {}

  catch(exception: CustomJwksException, host: ArgumentsHost): void {
    this.httpAdapterHost.httpAdapter.reply(
      host.switchToHttp().getResponse(),
      { filteredPath: exception.message },
      418,
    );
  }
}

@Injectable()
class PublicAwareGlobalGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!isPublic) {
      throw new UnauthorizedException("Authentication is required");
    }
    return true;
  }
}

@Controller("protected")
class ProtectedController {
  @Get()
  getProtected(): { ok: boolean } {
    return { ok: true };
  }
}

/**
 * Encodes an unsigned compact JWT carrying an arbitrary header for parser tests.
 * @param header - Raw JWT header fields.
 * @returns Compact JWT string with a placeholder signature.
 */
function forgeTokenHeader(header: Record<string, unknown>): string {
  const encode = (value: unknown) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${encode(header)}.${encode({ sub: "user:1", exp: 9_999_999_999 })}.c2lnbmF0dXJl`;
}

describe("standalone JWT module", () => {
  let sharedOrm: PgliteORM;
  let sharedOrmProxy: MikroORM;
  let app: INestApplication | undefined;
  const secret =
    "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_";

  beforeAll(async () => {
    sharedOrm = await MikroORM.init({
      driver: PgliteDriver,
      dbName: "memory://",
      driverOptions: { destroy: false },
      entities: [Jwk],
      entityRepository: JwkRepository,
    });
    try {
      await sharedOrm.schema.create();
    } catch (error) {
      await sharedOrm.close(true);
      throw error;
    }
    sharedOrmProxy = Object.assign(
      Object.create(Object.getPrototypeOf(sharedOrm) as object) as MikroORM,
      sharedOrm,
      { close: () => Promise.resolve() },
    );
  });

  afterAll(async () => {
    await sharedOrm?.close(true);
  });

  /**
   * Returns the active test Nest application instance.
   * @returns Active Nest application.
   */
  function currentApp(): INestApplication {
    assert(app);
    return app;
  }

  beforeEach(async () => {
    (CryptService as unknown as { _instance: undefined })._instance = undefined;
    vi.stubEnv("AUTH_URL", undefined);
    vi.stubEnv("APP_URL", undefined);
    vi.stubEnv("CRYPT_SECRET", undefined);
    vi.stubEnv("APP_SECRET", undefined);
    pipeJwtService = undefined;
    await sharedOrm.em.getConnection().execute('truncate table "jwk"');
  });

  afterEach(async () => {
    vi.unstubAllEnvs();
    try {
      await app?.close();
    } finally {
      app = undefined;
    }
  });

  it("auto-registers Jwk via DatabaseModule.forFeature and requires CryptModule secret on bare import", async () => {
    vi.stubEnv("APP_URL", "http://app.example");

    await expect(
      Test.createTestingModule({
        imports: [
          DatabaseModule.forRoot({
            driver: PgliteDriver,
            dbName: "memory://",
            entities: [],
            healthCheck: false,
          }),
          JwtModule,
        ],
      })
        .overrideProvider(MikroORM)
        .useValue(sharedOrmProxy)
        .compile(),
    ).rejects.toThrow("Crypt secret is required.");

    vi.stubEnv("CRYPT_SECRET", secret);

    const moduleRef = await Test.createTestingModule({
      imports: [
        DatabaseModule.forRoot({
          driver: PgliteDriver,
          dbName: "memory://",
          entities: [],
        }),
        JwtModule,
      ],
      controllers: [ProtectedController],
      providers: [{ provide: APP_GUARD, useClass: PublicAwareGlobalGuard }],
    }).compile();

    let standaloneApp: INestApplication | undefined;
    try {
      standaloneApp = moduleRef.createNestApplication();
      standaloneApp.useLogger(false);
      standaloneApp.enableVersioning({
        type: VersioningType.URI,
        defaultVersion: "1",
      });
      const jwt = standaloneApp.get(JwtService);
      const crypt = standaloneApp.get(CryptService);
      standaloneApp.setGlobalPrefix("api");
      await standaloneApp.listen(0, "127.0.0.1");
      const url = await standaloneApp.getUrl();

      const orm = standaloneApp.get<PgliteORM>(MikroORM);
      await orm.schema.create();

      expect((await fetch(`${url}/api/v1/protected`)).status).toBe(401);

      const scope = { type: "access+jwt", audience: "api" };
      const token = await jwt.sign(
        {},
        { ...scope, subject: "user:1", expiresIn: 60 },
      );
      await expect(jwt.verify(token, scope)).resolves.toMatchObject({
        iss: "http://app.example",
        sub: "user:1",
      });

      const [storedKey] = await orm.em.fork().find(Jwk, {});
      expect(storedKey.privateKey).toBeUndefined();
      const [populatedKey] = await orm.em
        .fork()
        .find(Jwk, {}, { populate: ["privateKey"] });
      expect(populatedKey.privateKey).toContain("BEGIN PRIVATE KEY");

      const [rawRow] = await orm.em
        .getConnection()
        .execute<{ private_key: string }[]>('select private_key from "jwk"');
      await expect(crypt.decrypt(rawRow.private_key)).rejects.toThrow();
      await expect(
        crypt.decrypt(rawRow.private_key, { context: "jwt" }),
      ).resolves.toContain("BEGIN PRIVATE KEY");

      const jwksResponse = await fetch(`${url}/.well-known/jwks.json`);
      expect(jwksResponse.status).toBe(404);
      const jwksBody = await jwt.getJwks();
      expect(jwksBody.keys).toHaveLength(1);
      expect(jwksBody.keys[0]?.kid).toBe(decodeProtectedHeader(token).kid);
    } finally {
      await (standaloneApp ?? moduleRef).close();
    }
  });

  it("supports APP_SECRET fallback with JwtModule.forRoot({}) and overrides defaults when static JwtModule coexists", async () => {
    vi.stubEnv("APP_URL", "http://default.example");
    vi.stubEnv("APP_SECRET", secret);

    @Module({
      imports: [JwtModule],
    })
    class ConsumerModule {}

    const moduleRef = await Test.createTestingModule({
      imports: [
        DatabaseModule.forRoot({
          driver: PgliteDriver,
          dbName: "memory://",
          entities: [],
          healthCheck: false,
        }),
        ConsumerModule,
        JwtModule.forRoot({
          issuer: "http://override.example",
          path: "/custom/jwks.json",
        }),
      ],
    })
      .overrideProvider(MikroORM)
      .useValue(sharedOrmProxy)
      .compile();

    let overrideApp: INestApplication | undefined;
    try {
      overrideApp = moduleRef.createNestApplication();
      overrideApp.useLogger(false);
      await overrideApp.listen(0, "127.0.0.1");
      const url = await overrideApp.getUrl();

      const jwt = overrideApp.get(JwtService);

      const token = await jwt.sign(
        {},
        {
          type: "access+jwt",
          audience: "api",
          subject: "user:1",
          expiresIn: 60,
        },
      );
      expect(decodeJwt(token).iss).toBe("http://override.example");
      expect((await fetch(`${url}/custom/jwks.json`)).status).toBe(200);
      expect((await fetch(`${url}/.well-known/jwks.json`)).status).toBe(404);
    } finally {
      await (overrideApp ?? moduleRef).close();
    }
  });

  it.each([false, true])(
    "marks the JWKS controller with @Public() and VERSION_NEUTRAL by default (async options: %s)",
    async (asyncOptions) => {
      const path = "/keys/public.json";
      let skipThrottleMetadata: unknown;
      const url = await createApp(
        {
          issuer: "http://localhost",
          path,
          ...(asyncOptions
            ? {
                decorators: [
                  Public(),
                  (target) => {
                    SetMetadata("skipThrottle", true)(target);
                    skipThrottleMetadata = Reflect.getMetadata(
                      "skipThrottle",
                      target,
                    );
                  },
                ],
              }
            : {}),
        },
        "api",
        asyncOptions,
        [path],
        (createdApp) => {
          createdApp.enableVersioning({
            type: VersioningType.URI,
            defaultVersion: "1",
          });
          const jwt = createdApp.get(JwtService);
          vi.spyOn(jwt, "getJwks").mockResolvedValue({ keys: [] });
          return Promise.resolve();
        },
        true,
      );
      if (asyncOptions) {
        expect(skipThrottleMetadata).toBe(true);
      }
      const jwks = await fetch(`${url}${path}`);
      expect(jwks.status).toBe(200);
      expect(await jwks.json()).toEqual({ keys: [] });
      expect((await fetch(`${url}/api/v1/protected`)).status).toBe(401);
      expect((await fetch(`${url}/api${path}`)).status).toBe(404);
      expect((await fetch(`${url}/v1${path}`)).status).toBe(404);
      expect((await fetch(`${url}/.well-known/jwks.json`)).status).toBe(404);
    },
  );

  it.each([false, true])(
    "supports @UseGuards, @UseInterceptors, @UsePipes, and @UseFilters in decorators (async options: %s)",
    async (asyncOptions) => {
      const path = "/keys/enhanced.json";
      const url = await createApp(
        {
          issuer: "http://localhost",
          path,
          decorators: [
            Public(),
            UseGuards(InjectableJwksGuard),
            UseInterceptors(InjectableJwksInterceptor),
            UsePipes(InjectableJwksPipe),
            UseFilters(InjectableJwksFilter),
          ],
        },
        undefined,
        asyncOptions,
        [],
        (createdApp) => {
          vi.spyOn(createdApp.get(JwtService), "getJwks").mockResolvedValue({
            keys: [],
          });
          return Promise.resolve();
        },
        true,
      );

      expect(pipeJwtService).toBe(currentApp().get(JwtService));

      const okResponse = await fetch(`${url}${path}`);
      expect(okResponse.status).toBe(200);
      expect(okResponse.headers.get("x-jwks-path")).toBe(path);
      expect(await okResponse.json()).toEqual({ keys: [] });

      const deniedResponse = await fetch(`${url}${path}`, {
        headers: { "x-deny-jwks": "1" },
      });
      expect(deniedResponse.status).toBe(403);

      const filteredResponse = await fetch(`${url}${path}`, {
        headers: { "x-trigger-filter": "1" },
      });
      expect(filteredResponse.status).toBe(418);
      expect(await filteredResponse.json()).toEqual({ filteredPath: path });
    },
  );

  it("uses 30-day Ed25519 rotation by default and handles PGlite transactions safely", async () => {
    const url = await createApp({ issuer: "http://auth.example" });
    const signer = currentApp().get(JwtService);
    const scope = { type: "download+jwt", audience: "files" };
    const claims = {
      ...scope,
      subject: "user:1",
      expiresIn: 60 * 60 * 24 * 30,
    };

    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      const start = Date.now();
      const initial = await fetch(`${url}/.well-known/jwks.json`);
      expect(initial.status).toBe(200);
      expect(await initial.json()).toEqual({ keys: [] });
      expect(await sharedOrm.em.fork().count(Jwk)).toBe(0);

      // Creating and reusing signing keys works seamlessly both inside and outside PGlite transactions.
      const txFirst = await sharedOrm.em.transactional(async () => {
        const token = await signer.sign({}, claims);
        await expect(signer.verify(token, scope)).resolves.toMatchObject({
          sub: "user:1",
        });
        expect((await signer.getJwks()).keys).toHaveLength(1);
        return token;
      });
      const header = decodeProtectedHeader(txFirst);
      expect(header.alg).toBe("Ed25519");
      expect(await sharedOrm.em.fork().count(Jwk)).toBe(1);

      vi.setSystemTime(start + 5_000);
      const second = await signer.sign({}, { ...claims, subject: "user:2" });
      expect(decodeProtectedHeader(second).kid).toBe(header.kid);
      expect(await sharedOrm.em.fork().count(Jwk)).toBe(1);

      const [storedKey] = await sharedOrm.em
        .fork()
        .find(Jwk, {}, { populate: ["privateKey"] });
      expect(storedKey.publicKey).toMatchObject({
        kty: "OKP",
        crv: "Ed25519",
        alg: "Ed25519",
      });
      expect(storedKey.privateKey).toContain("BEGIN PRIVATE KEY");
      expect(storedKey.expiresAt.getTime()).toBe(
        start + 30 * 24 * 60 * 60 * 1000,
      );

      await sharedOrm.em.transactional(async () => {
        const txToken = await signer.sign({}, claims);
        expect(decodeProtectedHeader(txToken).kid).toBe(header.kid);
        await expect(signer.verify(txToken, scope)).resolves.toMatchObject({
          sub: "user:1",
        });
        expect((await signer.getJwks()).keys).toHaveLength(1);
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it("inserts only the signing key and rolls it back with the caller's transaction", async () => {
    await createApp({ issuer: "http://auth.example" });
    const signer = currentApp().get(JwtService);
    const claims = {
      type: "download+jwt",
      audience: "files",
      subject: "user:1",
      expiresIn: 60,
    };
    const rollback = new Error("rollback");
    await expect(
      sharedOrm.em.transactional(async (tx) => {
        // This incomplete key would fail an insert if signing flushed the caller's unit of work.
        tx.persist(new Jwk());
        const token = await signer.sign({}, claims);
        const rows = await tx.execute<{ id: string }[]>('select id from "jwk"');
        expect(rows).toEqual([{ id: decodeProtectedHeader(token).kid }]);
        throw rollback;
      }),
    ).rejects.toBe(rollback);
    expect(await sharedOrm.em.fork().count(Jwk)).toBe(0);
  });

  it("rotates keys on schedule, re-acquires stalled keys, and keeps tokens verifiable through exp", async () => {
    vi.stubEnv("AUTH_URL", "http://auth.example");
    vi.stubEnv("APP_URL", "http://app.example");
    const rotatedOptions: JwtModuleOptions = {
      alg: "ES256",
      rotationInterval: 10,
      gracePeriod: 20,
    };
    const url = await createApp(rotatedOptions);
    const containers: TestingModule[] = [];
    const scope = { type: "test+jwt", audience: "test" };
    const claims = { ...scope, subject: "user:1", expiresIn: 20 };
    const otherType = { ...claims, type: "other+jwt" };

    try {
      const longGraceContainer = await createJwtContainer({
        alg: "ES256",
        rotationInterval: 10,
        gracePeriod: 50,
      });
      containers.push(longGraceContainer);
      const longGraceSigner = longGraceContainer.get(JwtService);
      const firstSigner = currentApp().get(JwtService);
      const nextAlgOptions: JwtModuleOptions = {
        ...rotatedOptions,
        alg: "ES512",
      };
      const secondContainer = await createJwtContainer(nextAlgOptions);
      containers.push(secondContainer);
      const secondSigner = secondContainer.get(JwtService);
      const thirdContainer = await createJwtContainer(nextAlgOptions);
      containers.push(thirdContainer);
      const thirdSigner = thirdContainer.get(JwtService);

      vi.useFakeTimers({ toFake: ["Date"] });
      const start = Date.now();
      const initial = await fetch(`${url}/.well-known/jwks.json`);
      expect(initial.status).toBe(200);
      expect(await initial.json()).toEqual({ keys: [] });
      expect(await sharedOrm.em.fork().count(Jwk)).toBe(0);

      // Issue two concurrent 50s tokens on an empty table to exercise inflight key coalescing outside transactions.
      const [longToken, secondLongToken] = await Promise.all([
        longGraceSigner.sign(
          {},
          { ...scope, subject: "user:1", expiresIn: 50 },
        ),
        longGraceSigner.sign(
          {},
          { ...scope, subject: "user:2", expiresIn: 50 },
        ),
      ]);
      const oldHeader = decodeProtectedHeader(longToken);
      expect(oldHeader.alg).toBe("ES256");
      expect(decodeProtectedHeader(secondLongToken).kid).toBe(oldHeader.kid);

      const [reused, other] = await Promise.all([
        firstSigner.sign({}, claims),
        firstSigner.sign({}, otherType),
      ]);
      expect(decodeJwt(reused).iss).toBe("http://app.example");
      expect(decodeProtectedHeader(reused).kid).toBe(oldHeader.kid);
      expect(decodeProtectedHeader(other).kid).toBe(oldHeader.kid);
      await expect(firstSigner.verify(other, scope)).rejects.toThrow(
        "Invalid token",
      );
      await expect(
        firstSigner.sign({}, { ...claims, expiresIn: 21 }),
      ).rejects.toThrow("JWT expiry cannot exceed JWKS gracePeriod");

      const activeJwks = await firstSigner.getJwks();
      expect(activeJwks).toEqual({
        keys: [
          expect.objectContaining({
            kid: oldHeader.kid,
            alg: "ES256",
            crv: "P-256",
            use: "sig",
          }),
        ],
      });
      const [firstKey] = await sharedOrm.em.fork().find(Jwk, {});
      expect(firstKey.createdAt.getTime()).toBe(start);
      expect(firstKey.expiresAt.getTime()).toBe(start + 10_000);
      expect(await sharedOrm.em.fork().count(Jwk)).toBe(1);

      const explicitContainer = await createJwtContainer({
        ...rotatedOptions,
        issuer: "https://explicit.example",
      });
      containers.push(explicitContainer);
      const explicit = explicitContainer.get(JwtService);
      expect(decodeJwt(await explicit.sign({}, claims)).iss).toBe(
        "https://explicit.example",
      );
      const emptyConfig = createConfigStub({ CRYPT_SECRET: secret });
      await expect(
        createJwtContainer(rotatedOptions, emptyConfig),
      ).rejects.toThrow("JWT issuer is required. Set issuer or APP_URL.");

      // Simulate clock advancing past key expiry while loading the selected key so sign() re-acquires a fresh ES512 key.
      vi.setSystemTime(start + 9_000);
      const originalFindOrCreate = (
        Reflect.get(
          secondSigner,
          "findOrCreateSigningKey",
        ) as () => Promise<Jwk>
      ).bind(secondSigner);
      let advancedDuringLoad = false;
      const loadSpy = vi
        .spyOn(
          secondSigner as unknown as {
            findOrCreateSigningKey: () => Promise<Jwk>;
          },
          "findOrCreateSigningKey",
        )
        .mockImplementation(async () => {
          const key = await originalFindOrCreate();
          if (!advancedDuringLoad) {
            advancedDuringLoad = true;
            vi.setSystemTime(start + 11_000);
          }
          return key;
        });
      let rotatedToken: string;
      try {
        rotatedToken = await secondSigner.sign({}, claims);
      } finally {
        loadSpy.mockRestore();
      }
      const rotatedHeader = decodeProtectedHeader(rotatedToken);
      expect(rotatedHeader.alg).toBe("ES512");
      expect(rotatedHeader.kid).not.toBe(oldHeader.kid);
      expect(decodeJwt(rotatedToken).iat).toBe(
        Math.floor((start + 11_000) / 1000),
      );
      expect(decodeJwt(rotatedToken).exp).toBe(
        Math.floor((start + 11_000) / 1000) + 20,
      );
      expect(await sharedOrm.em.fork().count(Jwk)).toBe(2);

      // Concurrent peer signers reuse the fresh rotated key and JWKS reads never create keys.
      const expiredJwks = await fetch(`${url}/.well-known/jwks.json`);
      const expiredJwksBody = (await expiredJwks.json()) as {
        keys: { kid: string; crv: string }[];
      };
      expect(expiredJwksBody.keys.map(({ kid }) => kid)).toEqual([
        rotatedHeader.kid,
        oldHeader.kid,
      ]);
      expect(expiredJwksBody.keys[0]?.crv).toBe("P-521");
      expect(await sharedOrm.em.fork().count(Jwk)).toBe(2);

      const concurrent = await thirdSigner.sign({}, claims);
      expect(decodeProtectedHeader(concurrent).kid).toBe(rotatedHeader.kid);
      await expect(firstSigner.verify(longToken, scope)).resolves.toMatchObject(
        { sub: "user:1" },
      );
      await expect(
        secondSigner.verify(rotatedToken, scope),
      ).resolves.toMatchObject({ sub: "user:1" });

      // At start + 30s, firstKey leaves firstSigner's 20s gracePeriod so longToken (exp = 50s) is rejected,
      // while rotatedToken (created at +11s, verifiable until +41s, exp = +31s) still verifies.
      vi.setSystemTime(start + 30_000);
      await expect(firstSigner.verify(longToken, scope)).rejects.toThrow(
        "Invalid token",
      );
      await expect(
        secondSigner.verify(rotatedToken, scope),
      ).resolves.toMatchObject({ sub: "user:1" });
      expect((await firstSigner.getJwks()).keys.map(({ kid }) => kid)).toEqual([
        rotatedHeader.kid,
      ]);

      vi.setSystemTime(start + 41_000);
      const retiredJwks = await fetch(`${url}/.well-known/jwks.json`);
      expect(retiredJwks.status).toBe(200);
      expect(await retiredJwks.json()).toEqual({ keys: [] });
      expect(await sharedOrm.em.fork().count(Jwk)).toBe(2);
    } finally {
      vi.useRealTimers();
      await Promise.all(containers.map((container) => container.close()));
    }
  });

  it("applies signing options before payload claims and defaults only missing values", async () => {
    await createApp({ issuer: "https://app.example", gracePeriod: 120 });
    const signer = currentApp().get(JwtService);
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      const now = Math.floor(Date.now() / 1000);
      const payload = {
        iss: "https://auth.example",
        aud: ["api", "files"],
        sub: "original",
        iat: now - 10,
        exp: now - 1,
        scope: "files:read",
      };
      const token = await signer.sign(payload, {
        type: "test+jwt",
        audience: "files",
        subject: "replacement",
        expiresIn: 60,
      });
      expect(decodeJwt(token)).toEqual({
        ...payload,
        aud: "files",
        sub: "replacement",
        exp: now + 60,
      });

      const mixed = await signer.sign(
        { aud: payload.aud, exp: now + 30 },
        { type: "test+jwt", subject: "owner" },
      );
      await expect(
        signer.verify(mixed, { type: "test+jwt", audience: "api" }),
      ).resolves.toEqual({
        iss: "https://app.example",
        aud: payload.aud,
        sub: "owner",
        iat: now,
        exp: now + 30,
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it("preserves a protocol issuer's claims and enforces key retention", async () => {
    await createApp({ issuer: "https://app.example", gracePeriod: 120 });
    const signer = currentApp().get(JwtService);
    const now = Math.floor(Date.now() / 1000);
    const claims = {
      iss: "https://auth.example/api/auth",
      sub: "user:1",
      aud: "https://api.example/api/articles",
      iat: now - 10,
      exp: now + 60,
      scope: "articles:read",
    };
    const options = { type: "at+jwt" };
    const token = await signer.sign(claims, options);
    expect(decodeJwt(token)).toEqual(claims);
    const { kid, typ } = decodeProtectedHeader(token);
    expect(typ).toBe("at+jwt");
    expect((await signer.getJwks()).keys[0].kid).toBe(kid);
    await expect(
      signer.verify(token, { type: "at+jwt", audience: claims.aud }),
    ).rejects.toThrow("Invalid token");
    await expect(signer.sign(claims, { type: "" })).rejects.toThrow(
      "JWT type is required",
    );
    await expect(signer.sign({ ...claims, iss: "" }, options)).rejects.toThrow(
      "JWT issuer is required",
    );
    await expect(signer.sign({ ...claims, aud: [] }, options)).rejects.toThrow(
      "JWT audience is required",
    );
    await expect(
      signer.sign(claims, { ...options, subject: "" }),
    ).rejects.toThrow("JWT subject is required");
    await expect(
      signer.sign({ aud: claims.aud, sub: claims.sub }, options),
    ).rejects.toThrow("expiry time");
    await expect(
      signer.sign({ ...claims, iat: now + 60, exp: now + 170 }, options),
    ).rejects.toThrow("gracePeriod");
    await expect(
      signer.sign({ ...claims, exp: now - 1 }, options),
    ).rejects.toThrow("signing window");
    await expect(
      signer.sign({ ...claims, exp: now + 120 }, options),
    ).rejects.toThrow("gracePeriod");
  });

  it("validates untrusted headers, runtime scopes, and active RLS transactions", async () => {
    await createApp({ issuer: "http://auth.example" });
    const jwt = currentApp().get(JwtService);
    const scope = { type: "test+jwt", audience: "test" };

    const validToken = await jwt.sign(
      {},
      { ...scope, subject: "user:1", expiresIn: 60 },
    );
    const validKid = decodeProtectedHeader(validToken).kid;

    for (const badHeader of [
      { alg: "Ed25519" },
      { alg: "Ed25519", kid: { $ne: null } },
      { alg: "Ed25519", kid: ["id-1"] },
      { alg: "Ed25519", kid: { invalidOperator: 1 } },
      { alg: "Ed25519", kid: 123 },
      { alg: "Ed25519", kid: "bad\0kid" },
      { alg: "ES256", kid: "missing-kid" },
      { alg: "Ed25519", kid: "00000000-0000-4000-8000-000000000000" },
      { alg: "ES256", kid: validKid },
    ]) {
      await expect(
        jwt.verify(forgeTokenHeader(badHeader), scope),
      ).rejects.toThrow(UnauthorizedException);
    }

    await expect(
      jwt.verify("anything", { type: "", audience: "test" }),
    ).rejects.toThrow("JWT type is required");
    await expect(
      jwt.verify("anything", { type: "test+jwt", audience: "   " }),
    ).rejects.toThrow("JWT audience is required");
    await expect(
      jwt.sign({}, { ...scope, subject: "", expiresIn: 60 }),
    ).rejects.toThrow("JWT subject is required");
    await expect(
      jwt.sign({}, { ...scope, subject: "user:1", expiresIn: 0 }),
    ).rejects.toThrow("JWT expiry must be a positive number of seconds");

    const rlsFork = sharedOrm.em.fork({
      useContext: true,
      session: { variables: { "app.tenant_id": "t1" } },
    });
    const rlsContainer = await Test.createTestingModule({
      imports: [
        DatabaseModule.forRoot({
          driver: PgliteDriver,
          dbName: "memory://",
          entities: [],
          healthCheck: false,
        }),
        CryptModule,
        JwtModule.forRoot({ issuer: "http://auth.example" }),
      ],
    })
      .overrideProvider(MikroORM)
      .useValue(sharedOrmProxy)
      .overrideProvider(EntityManager)
      .useValue(rlsFork)
      .compile();
    try {
      const rlsJwt = rlsContainer.get(JwtService);
      await rlsFork.transactional(async () => {
        expect((await rlsJwt.getJwks()).keys).toHaveLength(1);
      });
    } finally {
      await rlsContainer.close();
    }
  });

  /**
   * Compiles an isolated JWT container backed by the shared PGlite ORM.
   * @param options - JWT module configuration for this container.
   * @param configOverride - Optional ConfigService stub.
   * @returns Compiled Nest testing module.
   */
  async function createJwtContainer(
    options: JwtModuleOptions = {},
    configOverride?: ConfigService,
  ): Promise<TestingModule> {
    vi.stubEnv("CRYPT_SECRET", secret);
    const builder = Test.createTestingModule({
      imports: [
        DatabaseModule.forRoot({
          driver: PgliteDriver,
          dbName: "memory://",
          entities: [],
          healthCheck: false,
        }),
        CryptModule,
        JwtModule.forRoot(options),
      ],
    })
      .overrideProvider(MikroORM)
      .useValue(sharedOrmProxy);
    if (configOverride) {
      builder.overrideProvider(ConfigService).useValue(configOverride);
    }
    return await builder.compile();
  }

  /**
   * Starts a Nest application using the shared PGlite ORM, crypt, and JWT modules.
   * @param overrides - JWT module options.
   * @param prefix - Host global prefix.
   * @param asyncOptions - Whether to configure JWT asynchronously.
   * @param exclude - Host prefix exclusions.
   * @param beforePrefix - Optional callback before setting the global prefix.
   * @param withGlobalGuard - Whether to register an `IS_PUBLIC_KEY`-aware global guard.
   * @returns URL of the listening server.
   */
  async function createApp(
    overrides: JwtModuleOptions & JwtModuleExtrasOptions = {},
    prefix?: string,
    asyncOptions = false,
    exclude: string[] = [],
    beforePrefix?: (app: INestApplication) => Promise<void>,
    withGlobalGuard = false,
  ) {
    vi.stubEnv("CRYPT_SECRET", secret);
    const { path, decorators, ...runtimeOptions } = overrides;
    @Module({
      imports: [
        asyncOptions
          ? JwtModule.forRootAsync({
              ...(path !== undefined ? { path } : {}),
              ...(decorators !== undefined ? { decorators } : {}),
              useFactory: () => Promise.resolve(runtimeOptions),
            })
          : JwtModule.forRoot(overrides),
      ],
      exports: [JwtModule],
    })
    class ReexportedJwtModule {}

    const moduleRef = await Test.createTestingModule({
      imports: [
        DatabaseModule.forRoot({
          driver: PgliteDriver,
          dbName: "memory://",
          entities: [],
          healthCheck: false,
        }),
        CryptModule,
        ReexportedJwtModule,
      ],
      ...(withGlobalGuard
        ? {
            controllers: [ProtectedController],
            providers: [
              { provide: APP_GUARD, useClass: PublicAwareGlobalGuard },
            ],
          }
        : {}),
    })
      .overrideProvider(MikroORM)
      .useValue(sharedOrmProxy)
      .compile();
    let createdApp: INestApplication | undefined;
    try {
      createdApp = moduleRef.createNestApplication();
      createdApp.useLogger(false);
      await beforePrefix?.(createdApp);
      if (prefix) {
        createdApp.setGlobalPrefix(prefix, { exclude });
      }
      await createdApp.listen(0, "127.0.0.1");
      app = createdApp;
      return await createdApp.getUrl();
    } catch (error) {
      await (createdApp ?? moduleRef).close();
      throw error;
    }
  }
});
