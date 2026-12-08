import { S3Client } from "@aws-sdk/client-s3";

import type { FileS3Options } from "../interfaces/file-s-3-options.interface.js";
import type { S3StorageClients } from "../interfaces/s-3-storage-clients.interface.js";
import { createS3ClientConfig } from "./create-s-3-client-config.util.js";
import { normalizeBucketEndpointUrl } from "./normalize-bucket-endpoint-url.util.js";
import { normalizeStoragePath } from "./normalize-storage-path.util.js";

/**
 * Resolves validated S3 options and constructs public and internal S3 clients.
 * @param options - Optional S3 configuration.
 * @returns Resolved S3 clients, bucket identifiers, endpoint URL, and normalized root path.
 */
export function resolveS3StorageClients(
  options?: FileS3Options,
): S3StorageClients {
  const s3 = options ?? {};
  if (!s3.bucket?.trim()) {
    throw new Error("Storage bucket is required; set s3.bucket or S3_BUCKET");
  }
  if (Boolean(s3.accessKeyId) !== Boolean(s3.secretAccessKey)) {
    throw new Error(
      "Storage credentials require both accessKeyId and secretAccessKey",
    );
  }
  if (s3.bucketEndpoint && !s3.endpointUrl) {
    throw new Error("Storage bucketEndpoint requires endpointUrl");
  }

  const bucketEndpoint = s3.bucketEndpoint ?? false;
  const endpointUrl = normalizeBucketEndpointUrl(
    s3.endpointUrl,
    bucketEndpoint,
  );
  const internalBucketEndpoint = s3.internalBucketEndpoint ?? bucketEndpoint;
  const internalEndpointUrl = normalizeBucketEndpointUrl(
    s3.internalEndpointUrl ?? s3.endpointUrl,
    internalBucketEndpoint,
  );

  if (internalBucketEndpoint && !internalEndpointUrl) {
    throw new Error(
      "Storage internalBucketEndpoint requires internalEndpointUrl or endpointUrl",
    );
  }

  const bucket = s3.bucket.trim();
  const rootPath = normalizeStoragePath(s3.rootPath ?? "");
  const client = new S3Client(
    createS3ClientConfig(s3, endpointUrl, bucketEndpoint),
  );
  const clientBucket = bucketEndpoint && endpointUrl ? endpointUrl : bucket;
  const internalClientBucket =
    internalBucketEndpoint && internalEndpointUrl
      ? internalEndpointUrl
      : bucket;
  const internalClient =
    internalEndpointUrl === endpointUrl &&
    internalBucketEndpoint === bucketEndpoint
      ? client
      : new S3Client(
          createS3ClientConfig(s3, internalEndpointUrl, internalBucketEndpoint),
        );

  return {
    bucket,
    client,
    clientBucket,
    endpointUrl,
    internalClient,
    internalClientBucket,
    rootPath,
  };
}
