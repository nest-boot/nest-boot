import type { S3ClientConfig } from "@aws-sdk/client-s3";

import { OWNED_TESTING_S3_SERVER } from "../file.constants.js";
import type { FileS3Options } from "../interfaces/file-s3-options.interface.js";
import type { TestingS3Server } from "../interfaces/testing-s3-server.interface.js";

interface OwnedTestingS3Options extends FileS3Options {
  [OWNED_TESTING_S3_SERVER]?: TestingS3Server;
}

/**
 * Builds S3 client configuration with credentials, endpoint, and bucket addressing settings.
 * @param options - Storage module options.
 * @param endpointUrl - Normalized S3 endpoint URL, when configured.
 * @param bucketEndpoint - Whether the endpoint already identifies the bucket.
 * @returns AWS SDK S3Client configuration object.
 */
export function createS3ClientConfig(
  options: FileS3Options,
  endpointUrl: string | undefined,
  bucketEndpoint: boolean,
): S3ClientConfig {
  const { accessKeyId, forcePathStyle, region, secretAccessKey } = options;
  const testingServer = (options as OwnedTestingS3Options)[
    OWNED_TESTING_S3_SERVER
  ];

  return {
    ...(accessKeyId && secretAccessKey
      ? { credentials: { accessKeyId, secretAccessKey } }
      : {}),
    ...(endpointUrl
      ? { endpoint: endpointUrl }
      : testingServer
        ? { endpoint: testingServer.resolveEndpoint }
        : {}),
    ...(bucketEndpoint ? { bucketEndpoint: true } : {}),
    ...(bucketEndpoint || forcePathStyle === undefined
      ? {}
      : { forcePathStyle }),
    ...(region ? { region } : {}),
  };
}
