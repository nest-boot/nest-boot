import type { S3Client } from "@aws-sdk/client-s3";

/** Resolved public and internal S3 clients and bucket settings. */
export interface S3StorageClients {
  /** Configured S3 bucket name. */
  bucket: string;
  /** Public S3 client used for browser-facing presigned requests. */
  client: S3Client;
  /** Bucket identifier passed to public S3 client commands. */
  clientBucket: string;
  /** Normalized public S3 endpoint URL, when configured. */
  endpointUrl: string | undefined;
  /** Internal S3 client used for server-side object operations. */
  internalClient: S3Client;
  /** Bucket identifier passed to internal S3 client commands. */
  internalClientBucket: string;
  /** Normalized storage key prefix inside the bucket. */
  rootPath: string;
}
