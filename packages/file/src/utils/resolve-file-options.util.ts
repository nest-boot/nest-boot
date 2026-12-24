import { S3Client } from "@aws-sdk/client-s3";
import type { ConfigService } from "@nest-boot/config";

import {
  DEFAULT_FILE_URL_EXPIRES_IN,
  DEFAULT_TESTING_S3_REGION,
  DEFAULT_TESTING_S3_VALUE,
  DEFAULT_UPLOAD_TIMEOUT_MS,
  OWNED_TESTING_S3_SERVER,
} from "../file.constants.js";
import { DEFAULT_FILE_UPLOAD_LIMITS } from "../file-upload-limits.constants.js";
import type { FileModuleOptions } from "../interfaces/file-module-options.interface.js";
import type { FileS3Options } from "../interfaces/file-s3-options.interface.js";
import type { TestingS3Server } from "../interfaces/testing-s3-server.interface.js";
import { createS3ClientConfig } from "./create-s3-client-config.util.js";
import { createTestingS3Server } from "./create-testing-s3-server.util.js";
import { resolveS3Options } from "./resolve-s3-options.util.js";

/**
 * Checks whether the AWS SDK resolves a service endpoint from `AWS_ENDPOINT_URL*`
 * or an active shared AWS config profile (`endpoint_url`).
 * @param s3 - Resolved S3 options without an explicit `endpointUrl`.
 * @returns `true` when the AWS SDK already has a configured service endpoint.
 */
async function hasSdkConfiguredEndpoint(s3: FileS3Options): Promise<boolean> {
  const probe = new S3Client(createS3ClientConfig(s3, undefined, false));
  try {
    const configured = await probe.config.serviceConfiguredEndpoint?.();
    return Boolean(configured?.trim());
  } finally {
    probe.destroy();
  }
}

/**
 * Determines whether `FileModule` should attach a lazy loopback `fauxqs` server for testing.
 * @param s3 - Resolved S3 options from explicit config and `S3_*` environment variables.
 * @param configService - Nest Boot ConfigService instance.
 * @returns `true` when `NODE_ENV=testing` and no explicit or profile S3 endpoint is configured.
 */
async function shouldUseTestingS3Server(
  s3: FileS3Options,
  configService: ConfigService,
): Promise<boolean> {
  if (
    !configService.isTesting ||
    s3.endpointUrl ||
    s3.internalEndpointUrl ||
    s3.bucketEndpoint ||
    s3.internalBucketEndpoint ||
    Boolean(s3.accessKeyId) !== Boolean(s3.secretAccessKey) ||
    configService.get("AWS_ENDPOINT_URL_S3")?.trim() ||
    configService.get("AWS_ENDPOINT_URL")?.trim()
  ) {
    return false;
  }
  return !(await hasSdkConfiguredEndpoint(s3));
}

/**
 * Resolves runtime `FileModuleOptions` from explicit options and `ConfigService`.
 * @param options - Explicit runtime file module options, if provided.
 * @param configService - Nest Boot ConfigService instance.
 * @returns Resolved file module options with S3, upload, and redirect defaults merged.
 */
export async function resolveFileOptions(
  options: FileModuleOptions | undefined,
  configService: ConfigService,
): Promise<FileModuleOptions> {
  const rawOptions = options ?? {};
  const resolvedS3 = resolveS3Options(rawOptions.s3, configService);
  let s3: FileS3Options = resolvedS3;
  let testingServer: TestingS3Server | undefined;

  if (await shouldUseTestingS3Server(resolvedS3, configService)) {
    const bucket = resolvedS3.bucket?.trim() ?? DEFAULT_TESTING_S3_VALUE;
    testingServer = createTestingS3Server(bucket);
    const hasCredentials = Boolean(
      resolvedS3.accessKeyId && resolvedS3.secretAccessKey,
    );
    s3 = {
      ...resolvedS3,
      ...(hasCredentials
        ? {}
        : {
            accessKeyId: DEFAULT_TESTING_S3_VALUE,
            secretAccessKey: DEFAULT_TESTING_S3_VALUE,
          }),
      bucket,
      forcePathStyle: resolvedS3.forcePathStyle ?? true,
      region: resolvedS3.region ?? DEFAULT_TESTING_S3_REGION,
    };
    Object.defineProperty(s3, OWNED_TESTING_S3_SERVER, {
      value: testingServer,
      enumerable: false,
      configurable: true,
    });
  }

  const resolved: FileModuleOptions = {
    ...rawOptions,
    s3,
    upload: {
      ...rawOptions.upload,
      expiresIn: rawOptions.upload?.expiresIn ?? DEFAULT_FILE_URL_EXPIRES_IN,
      timeout: rawOptions.upload?.timeout ?? DEFAULT_UPLOAD_TIMEOUT_MS,
      limits: rawOptions.upload?.limits ?? [...DEFAULT_FILE_UPLOAD_LIMITS],
    },
    redirect: {
      ...rawOptions.redirect,
      expiresIn: rawOptions.redirect?.expiresIn ?? DEFAULT_FILE_URL_EXPIRES_IN,
    },
  };

  if (testingServer) {
    Object.defineProperty(resolved, OWNED_TESTING_S3_SERVER, {
      value: testingServer,
      enumerable: false,
      configurable: true,
    });
  }

  return resolved;
}
