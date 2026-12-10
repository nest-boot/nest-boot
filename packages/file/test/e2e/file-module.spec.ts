import { S3Client } from "@aws-sdk/client-s3";
import { ConfigModule } from "@nest-boot/config";
import { Injectable, Module } from "@nestjs/common";
import { Test, type TestingModule } from "@nestjs/testing";

import { FileModule } from "../../src/file.module.js";
import * as publicApi from "../../src/index.js";
import { FileService } from "../../src/index.js";
import { FilePromotionService } from "../../src/services/file-promotion.service.js";
import { FileStorageService } from "../../src/services/file-storage.service.js";
import { FileStorageClientService } from "../../src/services/file-storage-client.service.js";
import { FileTemporaryUploadService } from "../../src/services/file-temporary-upload.service.js";
import { FileTestModule } from "../fixtures/file-test.module.js";

@Injectable()
class StorageConsumer {
  constructor(readonly fileService: FileService) {}
}

@Module({ imports: [FileModule], providers: [StorageConsumer] })
class FeatureModule {}

describe("FileModule", () => {
  const modules: TestingModule[] = [];

  beforeEach(() => {
    for (const name of [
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
    ]) {
      vi.stubEnv(name, "");
    }
  });

  afterEach(async () => {
    await Promise.all(modules.splice(0).map((module) => module.close()));
    vi.unstubAllEnvs();
  });

  it("loads storage and client configuration from the environment", async () => {
    vi.stubEnv("S3_ACCESS_KEY_ID", "access-key");
    vi.stubEnv("S3_SECRET_ACCESS_KEY", "secret-key");
    vi.stubEnv("S3_ENDPOINT_URL", "https://environment-bucket.s3.local");
    vi.stubEnv("S3_INTERNAL_ENDPOINT_URL", "http://s3.internal:9000");
    vi.stubEnv("S3_BUCKET_ENDPOINT", "true");
    vi.stubEnv("S3_INTERNAL_BUCKET_ENDPOINT", "false");
    vi.stubEnv("S3_FORCE_PATH_STYLE", "true");
    vi.stubEnv("S3_REGION", "us-west-2");
    vi.stubEnv("S3_BUCKET", "environment-bucket");
    vi.stubEnv("S3_ROOT_PATH", "environment-root");
    const module = await compile(FileModule);
    const storage = module.get(FileStorageService);
    const { client, internalClient } = storageClients(storage);

    await expect(client.config.region()).resolves.toBe("us-west-2");
    expect(client.config.bucketEndpoint).toBe(true);
    await expect(client.config.endpoint?.()).resolves.toMatchObject({
      hostname: "environment-bucket.s3.local",
      protocol: "https:",
    });
    await expect(internalClient.config.endpoint?.()).resolves.toMatchObject({
      hostname: "s3.internal",
      port: 9000,
      protocol: "http:",
    });
    expect(internalClient.config.bucketEndpoint).toBe(false);
    expect(internalClient.config.forcePathStyle).toBe(true);
    await expect(internalClient.config.credentials()).resolves.toMatchObject({
      accessKeyId: "access-key",
      secretAccessKey: "secret-key",
    });
    expect(storage.bucket).toBe("environment-bucket");
    expect(storage.rootPath).toBe("environment-root");
    expect(() => module.get(S3Client)).toThrow();
  });

  it("supports synchronous registration, shares FileService with a static import, and keeps clients private", async () => {
    const module = await compile(
      FileModule.forRoot({
        s3: {
          accessKeyId: "registered-access-key",
          bucket: "registered-bucket",
          bucketEndpoint: true,
          endpointUrl: "https://registered-bucket.s3.public.example.com",
          forcePathStyle: true,
          internalBucketEndpoint: true,
          internalEndpointUrl:
            "http://registered-bucket.s3.internal.example.com:9000",
          region: "us-east-1",
          rootPath: "tenant",
          secretAccessKey: "registered-secret-key",
        },
      }),
      FeatureModule,
    );
    const storage = module.get(FileStorageService);
    const consumer = module.get(StorageConsumer);
    const { client, internalClient } = storageClients(storage);

    expect(module.get(FileService, { each: true })).toEqual([
      consumer.fileService,
    ]);
    expect(client).not.toBe(internalClient);
    expect(client.config.bucketEndpoint).toBe(true);
    expect(internalClient.config.bucketEndpoint).toBe(true);
    expect(client.config.forcePathStyle).toBe(false);
    expect(internalClient.config.forcePathStyle).toBe(false);
    expect(storage.bucket).toBe("registered-bucket");
    expect(storage.rootPath).toBe("tenant");
    expect(module.get(FileStorageClientService)).toBeInstanceOf(
      FileStorageClientService,
    );
    expect(module.get(FileTemporaryUploadService)).toBeInstanceOf(
      FileTemporaryUploadService,
    );
    expect(module.get(FilePromotionService)).toBeInstanceOf(
      FilePromotionService,
    );
    expect("FileStorageService" in publicApi).toBe(false);
    expect("FileStorageClientService" in publicApi).toBe(false);
    expect("FileTemporaryUploadService" in publicApi).toBe(false);
    expect("FilePromotionService" in publicApi).toBe(false);
    expect(() => module.get(S3Client)).toThrow();
  });

  it("merges async S3 options with environment defaults per setting", async () => {
    vi.stubEnv("S3_BUCKET", "environment-bucket");
    vi.stubEnv("S3_REGION", "us-east-1");
    vi.stubEnv("S3_FORCE_PATH_STYLE", "true");
    const useFactory = vi.fn(() =>
      Promise.resolve({ s3: { region: "eu-west-1", forcePathStyle: false } }),
    );
    const module = await compile(FileModule.forRootAsync({ useFactory }));
    const storage = module.get(FileStorageService);

    expect(useFactory).toHaveBeenCalledOnce();
    expect(storage.bucket).toBe("environment-bucket");
    expect(storageClients(storage).client.config.forcePathStyle).toBe(false);
    await expect(storageClients(storage).client.config.region()).resolves.toBe(
      "eu-west-1",
    );
  });

  it("reuses one client when the internal configuration is identical", async () => {
    const module = await compile(
      FileModule.forRoot({
        s3: {
          bucket: "registered-bucket",
          bucketEndpoint: true,
          endpointUrl: "https://registered-bucket.s3.public.example.com",
          region: "us-east-1",
        },
      }),
    );
    const storage = module.get(FileStorageService);
    const { client, internalClient } = storageClients(storage);
    const destroy = vi.spyOn(client, "destroy");

    expect(internalClient).toBe(client);
    expect(internalClient.config.bucketEndpoint).toBe(true);

    await module.close();
    modules.splice(modules.indexOf(module), 1);

    expect(destroy).toHaveBeenCalledOnce();
  });

  it("destroys both clients on application shutdown", async () => {
    const module = await compile(
      FileModule.forRoot({
        s3: {
          bucket: "registered-bucket",
          endpointUrl: "https://s3.public.example.com",
          internalEndpointUrl: "http://s3.internal:9000",
          region: "us-east-1",
        },
      }),
    );
    const storage = module.get(FileStorageService);
    const { client, internalClient } = storageClients(storage);
    const destroyClient = vi.spyOn(client, "destroy");
    const destroyInternalClient = vi.spyOn(internalClient, "destroy");

    await module.close();
    modules.splice(modules.indexOf(module), 1);

    expect(destroyClient).toHaveBeenCalledOnce();
    expect(destroyInternalClient).toHaveBeenCalledOnce();
  });

  it("fails fast when neither options nor S3_BUCKET define a bucket", async () => {
    vi.stubEnv("S3_BUCKET", "");

    await expect(compile(FileModule)).rejects.toThrow(
      "Storage bucket is required",
    );
  });

  it("requires both S3 credential values", async () => {
    vi.stubEnv("S3_SECRET_ACCESS_KEY", "");

    await expect(
      compile(
        FileModule.forRoot({
          s3: { accessKeyId: "access-key", bucket: "registered-bucket" },
        }),
      ),
    ).rejects.toThrow(
      "Storage credentials require both accessKeyId and secretAccessKey",
    );
  });

  it.each([
    [{ redirect: { expiresIn: 60, enabled: false } }, "fileRedirectController"],
    [
      { redirect: { expiresIn: 60, path: "private-files" } },
      "fileRedirectController",
    ],
    [{ redirect: { expiresIn: 60, decorators: [] } }, "fileRedirectController"],
    [
      { upload: { expiresIn: 60, decorators: [] } },
      "temporaryFileUploadResolver",
    ],
    [{ user: { enabled: false } }, "UserFileModule and WorkspaceFileModule"],
    [
      { workspace: { enabled: false } },
      "UserFileModule and WorkspaceFileModule",
    ],
  ] as const)(
    "rejects legacy factory options %j",
    async (legacy, replacement) => {
      await expect(
        compile(
          FileModule.forRootAsync({
            useFactory: () => ({
              s3: { bucket: "registered-bucket" },
              ...legacy,
            }),
          }),
        ),
      ).rejects.toThrow(replacement);
    },
  );

  it("reads S3 configuration through ConfigService instead of process.env directly", async () => {
    vi.stubEnv("APP_SECRET", "short");
    vi.stubEnv("S3_BUCKET", "ambient-bucket");

    const module = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          ignoreEnvFile: true,
          skipProcessEnv: true,
          validate: () => ({
            APP_SECRET:
              "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_",
            APP_URL: "https://config.example.com",
            S3_BUCKET: "config-bucket",
            S3_ROOT_PATH: "config-root",
          }),
        }),
        FileTestModule,
        FileModule,
      ],
    }).compile();
    modules.push(module);
    const storage = module.get(FileStorageService);

    expect(storage.bucket).toBe("config-bucket");
    expect(storage.rootPath).toBe("config-root");
  });

  /**
   * Returns compiled Nest testing module.
   * @param storageModule - Storage module registration to test.
   * @param featureModule - Feature module imported by the test application.
   * @returns Compiled Nest testing module.
   */
  async function compile(
    storageModule: typeof FileModule | ReturnType<typeof FileModule.forRoot>,
    featureModule?: typeof FeatureModule,
  ): Promise<TestingModule> {
    const module = await Test.createTestingModule({
      imports: [
        FileTestModule,
        storageModule,
        ...(featureModule ? [featureModule] : []),
      ],
    }).compile();
    modules.push(module);
    return module;
  }
});

/**
 * Returns public and internal S3 clients used by the storage instance.
 * @param storage - Storage service used for file operations.
 * @returns Public and internal S3 clients used by the storage instance.
 */
function storageClients(storage: FileStorageService): {
  client: S3Client;
  internalClient: S3Client;
} {
  return (
    storage as unknown as {
      fileStorageClientService: {
        client: S3Client;
        internalClient: S3Client;
      };
    }
  ).fileStorageClientService;
}
