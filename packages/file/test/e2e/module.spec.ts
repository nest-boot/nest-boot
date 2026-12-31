import { randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import { Readable } from "node:stream";

import {
  CreateBucketCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  S3Client,
} from "@aws-sdk/client-s3";
import { EntityManager as CoreEntityManager } from "@mikro-orm/core";
import { type EntityManager, MikroORM, PgliteDriver } from "@mikro-orm/pglite";
import { AuthAbility, User, Workspace } from "@nest-boot/auth";
import { ConfigService } from "@nest-boot/config";
import { DatabaseModule } from "@nest-boot/database";
import {
  BaseJob,
  BaseQueue,
  Job,
  type JobContext,
  Processor,
  Queue,
  QueueManager,
  QueueModule,
} from "@nest-boot/queue";
import { RequestContext } from "@nest-boot/request-context";
import { type INestApplication, Module } from "@nestjs/common";
import { Test, type TestingModule } from "@nestjs/testing";
import { z } from "zod";

import {
  MODULE_OPTIONS_TOKEN,
  OWNED_TESTING_S3_SERVER,
  STORAGE_TOKEN_META_KEY,
} from "../../src/file.constants.js";
import {
  File,
  FileModule,
  FileService,
  FileStatus,
  WorkspaceFile,
  WorkspaceFileModule,
  WorkspaceFileService,
} from "../../src/index.js";
import { FileStorageService } from "../../src/services/file-storage.service.js";
import { FileStorageClientService } from "../../src/services/file-storage-client.service.js";

const testRoot = `storage-e2e/${randomUUID()}`;
const testBucket = ConfigService.get("S3_BUCKET") ?? "test-bucket";

@Queue("server-upload")
class ServerUploadQueue extends BaseQueue {
  constructor() {
    super({ prefix: testRoot });
  }
}

@Job(ServerUploadQueue, "upload")
class ServerUploadJob extends BaseJob {
  readonly payloadSchema = z.object({ workspaceId: z.uuid() });
  readonly resultSchema = z.uuid();
}

@Processor(ServerUploadJob)
class ServerUploadProcessor {
  constructor(private readonly workspaceFileService: WorkspaceFileService) {}
  async process(job: JobContext<typeof ServerUploadJob>): Promise<string> {
    const saved = await this.workspaceFileService.uploadWorkspaceFile(
      job.payload.workspaceId,
      {
        filename: "report.txt",
        data: Readable.from(["permanent report"]),
        contentType: "text/plain",
        extension: "report.txt",
      },
    );
    return saved.id;
  }
}

@Module({
  imports: [FileModule, WorkspaceFileModule, QueueModule],
  providers: [ServerUploadJob, ServerUploadQueue, ServerUploadProcessor],
})
class FeatureModule {}

@Module({
  imports: [
    DatabaseModule.forRoot({
      driver: PgliteDriver,
      dbName: "memory://",
      entities: [],
    }),
    FileModule.forRoot({
      queue: { prefix: testRoot },
      s3: { bucket: testBucket, rootPath: testRoot },
      upload: {
        ssrf: {
          allowedHosts: ["127.0.0.1"],
        },
        limits: [{ fileSize: 1024 * 1024, mimeTypes: ["text/*", "image/*"] }],
      },
    }),
    FeatureModule,
  ],
})
class AppModule {}

describe("FileModule - e2e", () => {
  let moduleRef: TestingModule | undefined;
  let app: INestApplication;
  let storage: FileStorageService;
  let files: WorkspaceFileService;
  let em: EntityManager;
  let workspace: Workspace;
  let client: S3Client | undefined;
  let activeBucket = testBucket;
  let usesOwnedTestingS3 = false;
  const asFileCreator = <T>(
    run: () => Promise<T>,
    ability = new AuthAbility([{ action: "create", subject: WorkspaceFile }]),
  ) =>
    RequestContext.run(
      () => {
        RequestContext.set(
          CoreEntityManager,
          em.fork({
            session: {
              role: "authenticated",
              variables: { "app.auth.workspace.id": workspace.id },
            },
          }),
        );
        RequestContext.set(User, new User());
        RequestContext.set(Workspace, workspace);
        RequestContext.set(AuthAbility, ability);
        return run();
      },
      { type: "test" },
    );
  const importUrl = (originalSource: string) =>
    asFileCreator(() => files.importWorkspaceFile({ originalSource }));
  const requireClient = (): S3Client => {
    if (!client) {
      throw new Error("S3 client was not initialized");
    }
    return client;
  };
  const object = (key: string) => ({
    Bucket: activeBucket,
    Key: `${testRoot}/${key}`,
  });

  beforeAll(async () => {
    vi.stubEnv("REDIS_URL", ConfigService.get("REDIS_URL", "memory://"));
    vi.stubEnv("NODE_ENV", "testing");

    moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    try {
      app = moduleRef.createNestApplication();
      await app.listen(0, "127.0.0.1");
      const resolvedOptions =
        app.get<Record<PropertyKey, unknown>>(MODULE_OPTIONS_TOKEN);
      usesOwnedTestingS3 = Boolean(resolvedOptions[OWNED_TESTING_S3_SERVER]);
      const storageClient = app.get(FileStorageClientService);
      client = storageClient.internalClient;
      activeBucket = storageClient.internalClientBucket;
      if (!usesOwnedTestingS3) {
        await ensureBucketExists(client, activeBucket);
      }
      storage = app.get(FileStorageService);
      files = app.get(WorkspaceFileService);
      const orm = app.get(MikroORM);
      await orm.em.execute("create role authenticated nologin");
      await orm.em.execute("create role anonymous nologin");
      await orm.schema.create();
      await orm.em.execute(
        "grant select, insert, update on all tables in schema public to authenticated",
      );
      await orm.em.execute("grant select on jwk to anonymous");
      em = orm.em.fork();
      workspace = em.create(Workspace, { name: "Uploads" });
      await em.flush();
      await app.get(QueueManager).start(["server-upload", "file"]);
    } catch (error) {
      const closing = (app as INestApplication | undefined) ?? moduleRef;
      moduleRef = undefined;
      await closing?.close();
      throw error;
    }
  });

  afterAll(async () => {
    try {
      if (client && !usesOwnedTestingS3) {
        const { Contents } = await client.send(
          new ListObjectsV2Command({
            Bucket: activeBucket,
            Prefix: `${testRoot}/`,
          }),
        );
        const keys = (Contents ?? []).flatMap(({ Key }) =>
          Key ? [{ Key }] : [],
        );
        if (keys.length) {
          await client.send(
            new DeleteObjectsCommand({
              Bucket: activeBucket,
              Delete: { Objects: keys },
            }),
          );
        }
      }
    } finally {
      await ((app as INestApplication | undefined) ?? moduleRef)?.close();
      vi.unstubAllEnvs();
    }
  }, 60_000);

  it("uploads a temporary stream and redirects its signed link without a File record", async () => {
    const service = app.get(FileService);
    const before = await em.count(File);
    await expect(
      service.uploadTemporaryFile({
        filename: "../report.txt",
        contentType: "text/plain",
        data: "invalid",
      }),
    ).rejects.toThrow("Invalid filename");
    await expect(
      service.uploadTemporaryFile({
        filename: "report.txt",
        contentType: "text/plain",
        data: "invalid",
        signal: AbortSignal.abort(),
      }),
    ).rejects.toThrow();
    const key = await service.uploadTemporaryFile({
      filename: "report.txt",
      contentType: "text/plain",
      data: Readable.from(["temporary report"]),
    });
    expect(await service.isTemporaryFile(key)).toBe(true);
    expect(await em.count(File)).toBe(before);
    const link = await service.signTemporaryFileUrl(key, {
      expiresIn: 120,
      mimeType: "text/plain",
    });
    const url = new URL(link, await app.getUrl());
    expect(url.pathname).toBe("/files/" + key);
    const response = await fetch(url, { redirect: "manual" });
    expect(response.status).toBe(302);
    const target = new URL(response.headers.get("location") ?? "");
    expect(target.pathname.endsWith("/" + testRoot + "/" + key)).toBe(true);
    expect(
      Number(target.searchParams.get("X-Amz-Expires")),
    ).toBeLessThanOrEqual(120);
    expect(await (await fetch(target)).text()).toBe("temporary report");
    url.pathname = url.pathname.replace(".txt", ".png");
    expect((await fetch(url, { redirect: "manual" })).status).toBe(401);
  });

  it("uploads from an application queue through WorkspaceFileService without an Auth request", async () => {
    const queue = app.get(ServerUploadQueue);
    const job = await app
      .get(ServerUploadJob)
      .add(
        { workspaceId: workspace.id },
        { removeOnComplete: true, removeOnFail: true },
      );
    const id = await job.waitUntilFinished(queue.queueEvents, 15_000);
    const file = await em.fork().findOneOrFail(File, id);
    const permanentKey = file.storageKey;
    if (!permanentKey) {
      throw new Error("Expected a permanent S3 key");
    }
    await expect(files.signWorkspaceFileUrl(file)).rejects.toThrow();
    expect(await em.fork().findOneOrFail(File, file.id)).toMatchObject({
      storageKey: permanentKey,
      size: 16,
      status: FileStatus.READY,
    });
    expect(file.filename).toBe("report.txt");
    expect(permanentKey.endsWith(`/${file.id}.report.txt`)).toBe(true);
    expect(permanentKey).toMatch(/^files\/\d{4}\/\d{2}\/\d{2}\/.+\.txt$/);
    const stored = await requireClient().send(
      new GetObjectCommand(object(permanentKey)),
    );
    expect(await stored.Body?.transformToString()).toBe("permanent report");
  }, 30_000);

  it("stages client presigned POST uploads, previews resourceUrl, and promotes via importWorkspaceFile", async () => {
    const upload = await storage.createTemporaryFileUploadUrl({
      name: "note.txt",
      fileSize: 12,
      mimeType: "text/plain",
    });

    const form = new FormData();
    for (const field of upload.fields) {
      form.append(field.name, field.value);
    }
    form.append("file", new Blob(["hello staged"], { type: "text/plain" }));

    const uploadResponse = await fetch(upload.url, {
      method: "POST",
      body: form,
    });
    expect(uploadResponse.status).toBe(201);

    await expect(storage.isTemporaryFile(upload.resourceUrl)).resolves.toBe(
      true,
    );
    await expect(
      storage.isTemporaryFile("https://example.test/tmp/external.txt"),
    ).resolves.toBe(false);

    const previewResponse = await fetch(upload.resourceUrl);
    expect(previewResponse.ok).toBe(true);
    expect(previewResponse.headers.get("content-disposition")).toBe(
      "attachment",
    );
    await expect(previewResponse.text()).resolves.toBe("hello staged");

    const { storageKey: permanentKey } = await importUrl(upload.resourceUrl);
    const { storageKey: secondPermanentKey } = await importUrl(
      upload.resourceUrl,
    );
    const stagedFieldKey =
      upload.fields.find((field) => field.name === "key")?.value ?? "";
    const relativeTmpKey = stagedFieldKey.slice(testRoot.length + 1);

    expect(permanentKey).toMatch(/^files\/\d{4}\/\d{2}\/\d{2}\/.+\.txt$/);
    expect(secondPermanentKey).not.toBe(permanentKey);
    await expect(
      requireClient().send(new HeadObjectCommand(object(relativeTmpKey))),
    ).resolves.toMatchObject({
      ContentLength: 12,
    });
    const permanentStat = await requireClient().send(
      new HeadObjectCommand(object(permanentKey)),
    );
    expect(permanentStat).toMatchObject({
      ContentLength: 12,
      ContentType: "text/plain",
    });
    expect(permanentStat.Metadata).not.toHaveProperty(STORAGE_TOKEN_META_KEY);
    await expect(
      (
        await requireClient().send(new GetObjectCommand(object(permanentKey)))
      ).Body?.transformToString(),
    ).resolves.toBe("hello staged");

    // Unsigned tmp URL or tampered signature cannot promote staged objects with server credentials
    const unsignedTmpUrl = upload.resourceUrl.split("?", 1)[0] ?? "";
    await expect(storage.isTemporaryFile(unsignedTmpUrl)).rejects.toThrow(
      "Invalid or expired temporary file URL",
    );
    await expect(importUrl(unsignedTmpUrl)).rejects.toThrow(
      "Invalid or expired temporary file URL",
    );
  }, 30_000);

  it("imports external URLs to READY while honoring ssrf.allowedHosts", async () => {
    const server: Server = createServer((_req, res) => {
      res.writeHead(200, { "content-type": "image/png" });
      res.end("remote-png-data");
    });
    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", () => {
        resolve();
      });
    });

    try {
      const address = server.address();
      if (!address || typeof address === "string") {
        throw new Error("Expected TCP server address");
      }

      const { storageKey: key } = await importUrl(
        `http://127.0.0.1:${String(address.port)}/avatar.png`,
      );

      expect(key).toMatch(/^files\/\d{4}\/\d{2}\/\d{2}\/.+\.png$/);
      await expect(
        (
          await requireClient().send(new GetObjectCommand(object(key)))
        ).Body?.transformToString(),
      ).resolves.toBe("remote-png-data");

      await expect(
        importUrl("http://169.254.169.254/latest/meta-data/"),
      ).rejects.toThrow("disallowed network address");
    } finally {
      await new Promise<void>((resolve) => {
        server.close(() => {
          resolve();
        });
      });
    }
  }, 30_000);
  it("authorizes a one-use external URL and imports its inspected bytes through the file queue", async () => {
    let requests = 0;
    const server = createServer((_request, res) => {
      res.writeHead(++requests === 1 ? 200 : 410, {
        "content-type": "image/png",
      });
      res.end("inspected bytes");
    });
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve),
    );
    try {
      const addr = server.address();
      if (!addr || typeof addr === "string") {
        throw new Error("Expected a TCP address");
      }
      const ability = new AuthAbility([
        {
          action: "create",
          subject: WorkspaceFile,
          conditions: { mimeType: "image/png" },
        },
      ]);
      const imported = await asFileCreator(
        () =>
          files.importWorkspaceFile(
            {
              originalSource: `http://127.0.0.1:${String(addr.port)}/image.png`,
            },
            { background: true },
          ),
        ability,
      );
      expect(imported.status).toBe(FileStatus.PENDING);
      await vi.waitFor(
        async () => {
          const ready = await em.fork().findOneOrFail(File, imported.id);
          expect(ready.size).toBe(15);
          expect(ready.originalSource).toBeNull();
        },
        { timeout: 10000 },
      );
      expect(requests).toBe(1);
    } finally {
      await new Promise<void>((resolve) =>
        server.close(() => {
          resolve();
        }),
      );
    }
  }, 30000);
});

/**
 * Creates the test bucket when it is not already available.
 * @param client - Client used to communicate with the backing service.
 * @param bucket - S3 bucket used for the operation.
 */
async function ensureBucketExists(
  client: S3Client,
  bucket: string,
): Promise<void> {
  try {
    await client.send(new CreateBucketCommand({ Bucket: bucket }));
  } catch (error) {
    const errorName = (error as { name?: string }).name;
    if (
      errorName !== "BucketAlreadyExists" &&
      errorName !== "BucketAlreadyOwnedByYou"
    ) {
      throw error;
    }
  }
}
