import { EntityManager as CoreEntityManager } from "@mikro-orm/core";
import { MikroORM } from "@mikro-orm/pglite";
import { AuthAbility, User, Workspace } from "@nest-boot/auth";
import { ConfigService } from "@nest-boot/config";
import { QueueManager } from "@nest-boot/queue";
import { RequestContext } from "@nest-boot/request-context";
import { ScheduleRegistry } from "@nest-boot/schedule";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";

import { createConfigStub } from "../../../config/test/fixtures/create-config-stub.mjs";
import {
  FileModule,
  WorkspaceFile,
  WorkspaceFileModule,
  WorkspaceFileService,
} from "../../src/index.js";
import { FileLinkService } from "../../src/services/file-link.service.js";
import { FileStorageService } from "../../src/services/file-storage.service.js";
import { FileStorageClientService } from "../../src/services/file-storage-client.service.js";
import * as loadFauxqsModule from "../../src/utils/load-fauxqs.util.js";
import { FileTestModule } from "../fixtures/file-test.module.js";

describe("FileModule NODE_ENV=testing embedded S3 integration", () => {
  beforeEach(() => {
    vi.stubEnv("AWS_ENDPOINT_URL", "");
    vi.stubEnv("AWS_ENDPOINT_URL_S3", "");
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("does not open a listening S3 server when another provider fails during TestingModule.compile()", async () => {
    const loadSpy = vi.spyOn(loadFauxqsModule, "loadFauxqs");
    const FAILING_PROVIDER = Symbol("FAILING_PROVIDER");

    await expect(
      Test.createTestingModule({
        imports: [FileTestModule, FileModule.forRoot()],
        providers: [
          {
            provide: FAILING_PROVIDER,
            useFactory: () => {
              throw new Error("Simulated provider compile failure");
            },
          },
        ],
      })
        .overrideProvider(ConfigService)
        .useValue(
          createConfigStub({
            APP_SECRET: "testing-app-secret-at-least-32-chars",
            APP_URL: "https://app.example.com",
            NODE_ENV: "testing",
          }),
        )
        .overrideProvider(QueueManager)
        .useValue({ getQueues: () => [], waitForStop: () => Promise.resolve() })
        .overrideProvider(ScheduleRegistry)
        .useValue({ get: () => undefined })
        .compile(),
    ).rejects.toThrow("Simulated provider compile failure");

    expect(loadSpy).not.toHaveBeenCalled();
  });

  it("isolates loopback S3 servers per container, completes presigned POST upload and 302 download redirect, and shuts down cleanly", async () => {
    const createTestingContainer = () =>
      Test.createTestingModule({
        imports: [FileTestModule, FileModule.forRoot(), WorkspaceFileModule],
      })
        .overrideProvider(ConfigService)
        .useValue(
          createConfigStub({
            APP_SECRET: "testing-app-secret-at-least-32-chars",
            APP_URL: "https://app.example.com",
            NODE_ENV: "testing",
          }),
        )
        .overrideProvider(QueueManager)
        .useValue({ getQueues: () => [], waitForStop: () => Promise.resolve() })
        .overrideProvider(ScheduleRegistry)
        .useValue({ get: () => undefined })
        .compile();

    const [moduleA, moduleB] = await Promise.all([
      createTestingContainer(),
      createTestingContainer(),
    ]);

    let appA: INestApplication | undefined;
    try {
      appA = moduleA.createNestApplication();
      await Promise.all([appA.listen(0, "127.0.0.1"), moduleB.init()]);

      const clientServiceA = appA.get(FileStorageClientService);
      const clientServiceB = moduleB.get(FileStorageClientService);
      const endpointA = await clientServiceA.client.config.endpoint?.();
      const endpointB = await clientServiceB.client.config.endpoint?.();
      expect(endpointA).toMatchObject({
        hostname: "127.0.0.1",
        protocol: "http:",
      });
      expect(endpointB).toMatchObject({
        hostname: "127.0.0.1",
        protocol: "http:",
      });
      expect(endpointA?.port).not.toBe(endpointB?.port);
      expect(clientServiceA.bucket).toBe("testing");

      const orm = appA.get(MikroORM);
      await orm.em.execute("create role authenticated nologin");
      await orm.em.execute("create role anonymous nologin");
      await orm.schema.create();
      await orm.em.execute(
        "grant select, insert, update on all tables in schema public to authenticated",
      );
      await orm.em.execute("grant select on jwk to anonymous");

      const em = orm.em.fork();
      const workspace = em.create(Workspace, { name: "Testing S3" });
      await em.flush();

      const storage = appA.get(FileStorageService);
      const upload = await storage.createTemporaryFileUploadUrl({
        name: "hello.txt",
        fileSize: 17,
        mimeType: "text/plain",
      });

      const form = new FormData();
      for (const field of upload.fields) {
        form.append(field.name, field.value);
      }
      form.append(
        "file",
        new Blob(["embedded-s3-works"], { type: "text/plain" }),
      );

      const postResponse = await fetch(upload.url, {
        method: "POST",
        body: form,
      });
      expect(postResponse.status).toBe(201);

      const workspaceFiles = appA.get(WorkspaceFileService);
      const ability = new AuthAbility([
        { action: ["create", "read"], subject: WorkspaceFile },
      ]);
      const promoted = await RequestContext.run(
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
          return workspaceFiles.importWorkspaceFile({
            originalSource: upload.resourceUrl,
          });
        },
        { type: "test" },
      );

      expect(promoted.storageKey).toBeTruthy();
      const downloadPath = await appA
        .get(FileLinkService)
        .createFileDownloadUrl(promoted.storageKey ?? "", {
          subject: "user:1",
          mimeType: "text/plain",
        });

      const downloadUrl = new URL(downloadPath, await appA.getUrl());
      const redirectResponse = await fetch(downloadUrl, { redirect: "manual" });
      expect(redirectResponse.status).toBe(302);
      expect(redirectResponse.headers.get("location")).toContain(
        `http://127.0.0.1:${String(endpointA?.port)}/`,
      );

      const downloaded = await fetch(downloadUrl);
      expect(downloaded.status).toBe(200);
      expect(downloaded.headers.get("content-disposition")).toBe("attachment");
      await expect(downloaded.text()).resolves.toBe("embedded-s3-works");
    } finally {
      await Promise.all([appA?.close() ?? moduleA.close(), moduleB.close()]);
    }
  });
});
