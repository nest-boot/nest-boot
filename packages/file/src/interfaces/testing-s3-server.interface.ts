import type { S3Client } from "@aws-sdk/client-s3";

type ResolvedS3Endpoint = Awaited<
  ReturnType<NonNullable<S3Client["config"]["endpoint"]>>
>;

/** Lazy lifecycle controller for an embedded loopback `fauxqs` S3 server. */
export interface TestingS3Server {
  /** Starts the loopback server on demand and resolves its S3 SDK endpoint. */
  readonly resolveEndpoint: () => Promise<ResolvedS3Endpoint>;

  /** Stops the loopback server if it was started. */
  readonly close: () => Promise<void>;
}
