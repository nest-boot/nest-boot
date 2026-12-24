import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { createConfigStub } from "../../../config/test/fixtures/create-config-stub.mjs";
import { OWNED_TESTING_S3_SERVER } from "../file.constants.js";
import type { FileModuleOptions } from "../interfaces/file-module-options.interface.js";
import { closeOwnedTestingS3Server } from "./close-owned-testing-s3-server.util.js";
import { createS3ClientConfig } from "./create-s3-client-config.util.js";
import { resolveFileOptions } from "./resolve-file-options.util.js";

describe("resolveFileOptions", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("attaches a lazy loopback testing S3 server with testing defaults when NODE_ENV=testing and no endpoint is set", async () => {
    vi.stubEnv("AWS_ENDPOINT_URL", "");
    vi.stubEnv("AWS_ENDPOINT_URL_S3", "");

    const resolved = await resolveFileOptions(
      undefined,
      createConfigStub({ NODE_ENV: "testing" }),
    );

    try {
      expect(Object.keys(resolved)).not.toContain(
        String(OWNED_TESTING_S3_SERVER),
      );
      expect(
        (resolved as Record<PropertyKey, unknown>)[OWNED_TESTING_S3_SERVER],
      ).toBeDefined();
      expect(resolved.s3).toEqual({
        accessKeyId: "testing",
        bucket: "testing",
        forcePathStyle: true,
        region: "us-east-1",
        secretAccessKey: "testing",
      });

      const clientConfig = createS3ClientConfig(
        resolved.s3 ?? {},
        undefined,
        false,
      );
      expect(clientConfig.endpoint).toEqual(expect.any(Function));
    } finally {
      await closeOwnedTestingS3Server(resolved);
    }
  });

  it("preserves explicit bucket, credentials, region, and forcePathStyle when attaching the testing S3 server", async () => {
    vi.stubEnv("AWS_ENDPOINT_URL", "");
    vi.stubEnv("AWS_ENDPOINT_URL_S3", "");

    const resolved = await resolveFileOptions(
      {
        s3: {
          accessKeyId: "custom-key",
          bucket: "custom-bucket",
          forcePathStyle: false,
          region: "eu-west-1",
          rootPath: "tenant-a",
          secretAccessKey: "custom-secret",
        },
      },
      createConfigStub({ NODE_ENV: "testing" }),
    );

    try {
      expect(resolved.s3).toEqual({
        accessKeyId: "custom-key",
        bucket: "custom-bucket",
        forcePathStyle: false,
        region: "eu-west-1",
        rootPath: "tenant-a",
        secretAccessKey: "custom-secret",
      });
    } finally {
      await closeOwnedTestingS3Server(resolved);
    }
  });

  it("preserves S3 endpoints configured in an active AWS shared config profile", async () => {
    const dir = mkdtempSync(join(tmpdir(), "nest-boot-aws-profile-"));
    try {
      const configPath = join(dir, "config");
      writeFileSync(
        configPath,
        "[default]\nendpoint_url = http://profile-s3.local:9000\n",
      );
      vi.stubEnv("AWS_CONFIG_FILE", configPath);
      vi.stubEnv("AWS_PROFILE", "default");
      vi.stubEnv("AWS_ENDPOINT_URL", "");
      vi.stubEnv("AWS_ENDPOINT_URL_S3", "");

      const resolved = await resolveFileOptions(
        { s3: { bucket: "profile-bucket" } },
        createConfigStub({ NODE_ENV: "testing" }),
      );

      expect(
        (resolved as Record<PropertyKey, unknown>)[OWNED_TESTING_S3_SERVER],
      ).toBeUndefined();
      expect(resolved.s3).toEqual({ bucket: "profile-bucket" });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it.each<{
    label: string;
    options?: FileModuleOptions;
    env: Record<string, string>;
  }>([
    {
      label: "non-testing NODE_ENV",
      env: { NODE_ENV: "test" },
    },
    {
      label: "explicit S3_ENDPOINT_URL",
      env: { NODE_ENV: "testing", S3_ENDPOINT_URL: "http://localhost:9000" },
    },
    {
      label: "explicit S3_INTERNAL_ENDPOINT_URL",
      env: {
        NODE_ENV: "testing",
        S3_INTERNAL_ENDPOINT_URL: "http://internal:9000",
      },
    },
    {
      label: "explicit s3.bucketEndpoint without endpointUrl",
      options: { s3: { bucket: "files", bucketEndpoint: true } },
      env: { NODE_ENV: "testing" },
    },
    {
      label: "explicit s3.internalBucketEndpoint without endpointUrl",
      options: { s3: { bucket: "files", internalBucketEndpoint: true } },
      env: { NODE_ENV: "testing" },
    },
    {
      label: "partial S3 credentials",
      options: { s3: { bucket: "files", accessKeyId: "only-key" } },
      env: { NODE_ENV: "testing" },
    },
    {
      label: "AWS_ENDPOINT_URL_S3 set",
      env: {
        NODE_ENV: "testing",
        AWS_ENDPOINT_URL_S3: "http://localhost:9000",
      },
    },
    {
      label: "AWS_ENDPOINT_URL set",
      env: {
        NODE_ENV: "testing",
        AWS_ENDPOINT_URL: "http://localhost:9000",
      },
    },
  ])(
    "does not attach an embedded testing S3 server for $label",
    async ({ options, env }) => {
      const resolved = await resolveFileOptions(options, createConfigStub(env));
      expect(
        (resolved as Record<PropertyKey, unknown>)[OWNED_TESTING_S3_SERVER],
      ).toBeUndefined();
    },
  );
});
