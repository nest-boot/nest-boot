import type { S3ClientConfig } from "@aws-sdk/client-s3";

import type { StorageModuleOptions } from "../interfaces/storage-module-options.interface.js";

/**
 * Builds S3 client configuration with credentials, endpoint, and bucket addressing settings.
 * @param options - Storage module options.
 * @param endpointUrl - Normalized S3 endpoint URL, when configured.
 * @param bucketEndpoint - Whether the endpoint already identifies the bucket.
 * @returns AWS SDK S3Client configuration object.
 */
export function createS3ClientConfig(
  options: StorageModuleOptions,
  endpointUrl: string | undefined,
  bucketEndpoint: boolean,
): S3ClientConfig {
  const { accessKeyId, forcePathStyle, region, secretAccessKey } = options;

  return {
    ...(accessKeyId && secretAccessKey
      ? { credentials: { accessKeyId, secretAccessKey } }
      : {}),
    ...(endpointUrl ? { endpoint: endpointUrl } : {}),
    ...(bucketEndpoint ? { bucketEndpoint: true } : {}),
    ...(bucketEndpoint || forcePathStyle === undefined
      ? {}
      : { forcePathStyle }),
    ...(region ? { region } : {}),
  };
}
