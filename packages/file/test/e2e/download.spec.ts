import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { MikroORM } from "@mikro-orm/pglite";
import { IS_PUBLIC_KEY, Public } from "@nest-boot/common";
import { JwtService } from "@nest-boot/jwt";
import {
  type CanActivate,
  Controller,
  type ExecutionContext,
  Get,
  Inject,
  Injectable,
  Module,
  type NestInterceptor,
  UnauthorizedException,
  UseInterceptors,
  VersioningType,
} from "@nestjs/common";
import { APP_GUARD, Reflector, RouterModule } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import type { Observable } from "rxjs";

import { FileModule } from "../../src/index.js";
import { FileLinkService } from "../../src/services/file-link.service.js";
import { FileTestModule } from "../fixtures/file-test.module.js";

vi.mock("@aws-sdk/s3-request-presigner", () => ({ getSignedUrl: vi.fn() }));
const getSignedUrlMock = vi.mocked(getSignedUrl);

@Injectable()
class PublicAwareGlobalGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }
    throw new UnauthorizedException();
  }
}

@Controller("protected")
class ProtectedController {
  @Get()
  check(): { ok: boolean } {
    return { ok: true };
  }
}

const DOWNLOAD_HEADER = Symbol("DOWNLOAD_HEADER");

@Module({
  providers: [{ provide: DOWNLOAD_HEADER, useValue: "from-async-import" }],
  exports: [DOWNLOAD_HEADER],
})
class DownloadHeaderModule {}

@Injectable()
class DownloadHeaderInterceptor implements NestInterceptor {
  constructor(@Inject(DOWNLOAD_HEADER) private readonly header: string) {}

  intercept(
    context: ExecutionContext,
    next: { handle: () => Observable<unknown> },
  ): Observable<unknown> {
    context
      .switchToHttp()
      .getResponse<{ setHeader: (name: string, value: string) => void }>()
      .setHeader("x-download-enhanced", this.header);
    return next.handle();
  }
}

const ISOLATED_ENV_KEYS = [
  "AWS_ENDPOINT_URL",
  "AWS_ENDPOINT_URL_S3",
  "S3_ACCESS_KEY_ID",
  "S3_BUCKET",
  "S3_BUCKET_ENDPOINT",
  "S3_ENDPOINT_URL",
  "S3_FORCE_PATH_STYLE",
  "S3_INTERNAL_BUCKET_ENDPOINT",
  "S3_INTERNAL_ENDPOINT_URL",
  "S3_REGION",
  "S3_ROOT_PATH",
  "S3_SECRET_ACCESS_KEY",
];

beforeEach(() => {
  for (const name of ISOLATED_ENV_KEYS) {
    vi.stubEnv(name, "");
  }
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

it("signs and redirects a file link with the JWT module imported by FileModule", async () => {
  const module = await Test.createTestingModule({
    imports: [FileTestModule, FileModule.forRoot({ s3: { bucket: "files" } })],
  }).compile();
  const app = module.createNestApplication();
  try {
    await app.listen(0, "127.0.0.1");
    const orm = app.get(MikroORM);
    await orm.em.execute("create role authenticated nologin");
    await orm.em.execute("create role anonymous nologin");
    await orm.schema.create();
    await orm.em.execute("grant select on jwk to anonymous");
    const key = "files/2026/11/27/019b7cd3-9dad-71d1-80b4-00c04fd430c8.png";
    const link = await app.get(FileLinkService).createFileDownloadUrl(key, {
      subject: "user:42",
      mimeType: "image/png",
    });
    const target = "https://files.example.com/signed-get";
    getSignedUrlMock.mockResolvedValueOnce(target);
    const response = await fetch(new URL(link, await app.getUrl()), {
      redirect: "manual",
    });
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe(target);
  } finally {
    await app.close();
  }
});

it.each([
  {
    label: "when only the static module is imported",
    factory: () => {
      vi.stubEnv("S3_BUCKET", "files");
      return FileModule;
    },
  },
  {
    label: "when explicitly disabled (async)",
    factory: () =>
      FileModule.forRootAsync({
        fileRedirectController: false,
        useFactory: () => ({
          s3: { bucket: "files" },
          redirect: { baseURL: "unused" },
        }),
      }),
  },
])("leaves the download path free $label", async ({ factory }) => {
  @Public()
  @Controller("files")
  class CustomDownloadController {
    @Get("*key")
    getFile(): { custom: boolean } {
      return { custom: true };
    }
  }

  @Module({ controllers: [CustomDownloadController] })
  class CustomDownloadModule {}

  const module = await Test.createTestingModule({
    imports: [FileTestModule, factory(), CustomDownloadModule],
  }).compile();
  const app = module.createNestApplication();
  try {
    await app.listen(0, "127.0.0.1");
    const response = await fetch(`${await app.getUrl()}/files/files/file.txt`);
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ custom: true });
    const links = app.get(FileLinkService);
    const key = "files/2026/11/27/019b7cd3-9dad-71d1-80b4-00c04fd430c8.png";
    expect(links.parseFileDownloadUrl(`/files/${key}`)).toBeUndefined();
    await expect(
      links.createFileDownloadUrl(key, { subject: "user:42" }),
    ).rejects.toThrow("Storage downloads are disabled");
  } finally {
    await app.close();
    vi.unstubAllEnvs();
  }
});

it.each([
  {
    registration: "default",
    path: undefined,
    route: "files",
    excluded: false,
  },
  {
    registration: "sync",
    path: "/media/download/",
    route: "media/download",
    excluded: false,
  },
  {
    registration: "async",
    path: "assets/signed",
    route: "assets/signed",
    excluded: true,
  },
] as const)(
  "mounts the $registration download route at $route (excluded: $excluded) with @Public() and a version-neutral GET",
  async ({ registration, path: configuredPath, route, excluded }) => {
    vi.stubEnv("S3_BUCKET", "files");
    getSignedUrlMock.mockResolvedValue(
      "https://files.example.com/image.png?signature=example",
    );
    const prefix = registration === "default" ? "" : "gateway/api";
    const rootPath = registration === "async" ? "tenant-a" : "";
    const key =
      "files/2026/11/27/019b7cd3-9dad-71d1-80b4-00c04fd430c8.preview #? %.png";
    const exp = Math.floor(Date.now() / 1000) + 75;
    const expectedPayload = {
      bucket: "files",
      ...(rootPath ? { rootPath } : {}),
      key,
      mimeType: "image/webp",
    };
    const jwt = {
      sign: vi.fn<JwtService["sign"]>().mockResolvedValue("signed-token"),
      verify: vi
        .fn<JwtService["verify"]>()
        .mockResolvedValue({ ...expectedPayload, exp }),
    };

    const runtimeOptions = {
      s3: { bucket: "files", ...(rootPath ? { rootPath } : {}) },
      redirect: {
        baseURL: "https://downloads.example.com",
      },
    };
    const fileRedirectController = {
      path: configuredPath,
      ...(registration === "async"
        ? {
            decorators: [
              Controller({ version: "2" }),
              Public(),
              UseInterceptors(DownloadHeaderInterceptor),
            ],
          }
        : {}),
    };
    const registeredModule = {
      default: FileModule.forRoot(),
      sync: FileModule.forRoot({
        ...runtimeOptions,
        fileRedirectController,
      }),
      async: FileModule.forRootAsync({
        imports: [DownloadHeaderModule],
        fileRedirectController,
        useFactory: () => runtimeOptions,
      }),
    }[registration];
    const module = await Test.createTestingModule({
      imports: [
        FileTestModule,
        registeredModule,
        ...(registration === "async"
          ? [RouterModule.register([{ path: "business", module: FileModule }])]
          : []),
      ],
      controllers: [ProtectedController],
      providers: [{ provide: APP_GUARD, useClass: PublicAwareGlobalGuard }],
    })
      .overrideProvider(JwtService)
      .useValue(jwt)
      .compile();
    const app = module.createNestApplication();
    try {
      const links = app.get(FileLinkService);
      app.enableVersioning({
        type: VersioningType.URI,
        defaultVersion: "1",
      });
      if (prefix) {
        app.setGlobalPrefix(
          prefix,
          excluded ? { exclude: [`${route}/{*key}`] } : undefined,
        );
      }
      await app.listen(0, "127.0.0.1");
      const baseAppUrl = await app.getUrl();
      const protectedPath = `${prefix ? `/${prefix}` : ""}/v1/protected`;
      expect((await fetch(`${baseAppUrl}${protectedPath}`)).status).toBe(401);

      const link = await links.createFileDownloadUrl(key, {
        mimeType: "image/webp",
        subject: "user:42",
      });
      const effectivePrefix = prefix && !excluded ? `/${prefix}` : "";
      const missingPath = `${effectivePrefix}/${route}/404`;
      expect(links.missingFileDownloadUrl).toBe(
        `${registration === "default" ? "" : runtimeOptions.redirect.baseURL}${missingPath}`,
      );
      const missing = await fetch(new URL(missingPath, baseAppUrl), {
        redirect: "manual",
      });
      expect(missing.status).toBe(404);
      expect(await missing.text()).toBe("");
      expect(missing.headers.get("location")).toBeNull();
      expect(jwt.verify).not.toHaveBeenCalled();
      expect(getSignedUrlMock).not.toHaveBeenCalled();
      const path = `${effectivePrefix}/${route}/files/2026/11/27/019b7cd3-9dad-71d1-80b4-00c04fd430c8.preview%20%23%3F%20%25.png`;
      expect(link).toBe(
        `${registration === "default" ? "" : runtimeOptions.redirect.baseURL}${path}?token=signed-token`,
      );
      expect(links.parseFileDownloadUrl(link)).toBe(key);
      expect(links.parseFileDownloadUrl(`${path}?token=signed-token`)).toBe(
        key,
      );
      if (registration === "default") {
        expect(
          links.parseFileDownloadUrl(
            `https://api.example.com${path}?token=signed-token`,
          ),
        ).toBe(key);
      } else {
        expect(
          links.parseFileDownloadUrl(
            `https://other.example.com${path}?token=signed-token`,
          ),
        ).toBeUndefined();
      }
      expect(jwt.sign).toHaveBeenCalledWith(expectedPayload, {
        type: "file-download+jwt",
        audience: "file-download",
        subject: "user:42",
        expiresIn: 86_400,
      });

      const url = new URL(`${path}?token=signed-token`, baseAppUrl);
      const response = await fetch(url, { redirect: "manual" });
      expect(response.status).toBe(302);
      if (registration === "async") {
        expect(response.headers.get("x-download-enhanced")).toBe(
          "from-async-import",
        );
      }
      if (registration !== "default") {
        const defaultRoute = new URL(
          `/${prefix}/files/files/file.txt`,
          baseAppUrl,
        );
        expect((await fetch(defaultRoute)).status).toBe(404);
        expect(
          links.parseFileDownloadUrl(defaultRoute.pathname),
        ).toBeUndefined();
      }
      if (excluded) {
        const prefixedUrl = new URL(
          `/${prefix}/${route}/files/2026/11/27/019b7cd3-9dad-71d1-80b4-00c04fd430c8.preview%20%23%3F%20%25.png?token=signed-token`,
          baseAppUrl,
        );
        expect((await fetch(prefixedUrl, { redirect: "manual" })).status).toBe(
          404,
        );
      }
      expect(response.headers.get("location")).toBe(
        "https://files.example.com/image.png?signature=example",
      );
      expect(response.headers.get("cache-control")).toBe("no-store");

      const signedCall = getSignedUrlMock.mock.calls[0];
      const command = signedCall?.[1];
      const presignOptions = signedCall?.[2];
      expect(command).toBeInstanceOf(GetObjectCommand);
      expect(command?.input).toEqual({
        Bucket: "files",
        Key: rootPath ? `${rootPath}/${key}` : key,
        ResponseCacheControl: "no-store",
        ResponseContentDisposition: "inline",
        ResponseContentType: "image/webp",
      });
      const signingTime =
        presignOptions?.signingDate instanceof Date
          ? presignOptions.signingDate.getTime()
          : Number.NaN;
      expect(
        Math.floor(signingTime / 1000) + (presignOptions?.expiresIn ?? 0),
      ).toBe(exp);

      const wrongKey = new URL(url);
      wrongKey.pathname = wrongKey.pathname.replace(".preview", ".other");
      expect((await fetch(wrongKey, { redirect: "manual" })).status).toBe(401);

      jwt.verify.mockResolvedValueOnce({
        ...expectedPayload,
        bucket: "other-bucket",
        exp,
      });
      expect((await fetch(url, { redirect: "manual" })).status).toBe(401);

      jwt.verify.mockResolvedValueOnce({
        ...expectedPayload,
        rootPath: "other-root",
        exp,
      });
      expect((await fetch(url, { redirect: "manual" })).status).toBe(401);

      expect(getSignedUrlMock).toHaveBeenCalledTimes(1);
      if (registration === "default") {
        await expect(
          links.createFileDownloadUrl("404", { subject: "user:42" }),
        ).rejects.toThrow("Invalid storage download key");
        expect(
          (
            await fetch(
              new URL(`${missingPath}?token=signed-token`, baseAppUrl),
              { redirect: "manual" },
            )
          ).status,
        ).toBe(404);
        expect(getSignedUrlMock).toHaveBeenCalledTimes(1);
      }
      await expect(
        links.createFileDownloadUrl("nested/../private.png", {
          subject: "user:42",
        }),
      ).rejects.toThrow("Invalid storage download key");
    } finally {
      await app.close();
      vi.unstubAllEnvs();
    }
  },
);

it.each([
  [
    "forRoot",
    () =>
      FileModule.forRoot({
        s3: { bucket: "files" },
        fileRedirectController: { path: "/files/:id" },
      }),
    "File redirect path must contain only static URL segments",
  ],
  [
    "forRootAsync",
    () =>
      FileModule.forRootAsync({
        useFactory: () => ({
          s3: { bucket: "files" },
          redirect: null as never,
        }),
      }),
    "File redirect options must be an object",
  ],
] as const)(
  "rejects invalid redirect options with %s",
  async (_, register, message) => {
    await expect(
      (async () => {
        await Test.createTestingModule({
          imports: [FileTestModule, register()],
        }).compile();
      })(),
    ).rejects.toThrow(message);
  },
);

it("rejects malformed redirect controller options during registration", () => {
  expect(() =>
    FileModule.forRoot({ fileRedirectController: null as never }),
  ).toThrow("File redirect options must be an object");
});
