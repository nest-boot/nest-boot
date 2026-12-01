import { GetObjectCommand, type S3Client } from "@aws-sdk/client-s3";

const ENDPOINT_PROBE_SEGMENT = "__storage_probe__";

interface CapturedSerializedRequest {
  hostname: string;
  path: string;
  port?: number;
  protocol: string;
}

/**
 * Resolves the canonical base URL of a directory prefix using the S3 SDK's own command
 * serialization and endpoint middleware (supporting `AWS_ENDPOINT_URL_S3`, shared profiles,
 * `bucketEndpoint`, `forcePathStyle`, and virtual-hosted bucket addressing without credentials).
 * @param client - S3 client whose endpoint rules should be applied.
 * @param clientBucket - Bucket parameter passed to `GetObjectCommand` (`clientBucket` or `internalClientBucket`).
 * @param objectPrefix - Bucket-relative directory prefix without trailing slash (for example `"tmp"` or `"tenant/tmp"`).
 * @returns Base URL ending with `/` for objects under `objectPrefix`.
 */
export async function resolveS3PrefixBaseUrl(
  client: S3Client,
  clientBucket: string,
  objectPrefix: string,
): Promise<URL> {
  const stack = client.middlewareStack.clone();
  stack.remove("httpAuthSchemeMiddleware");

  let captured: CapturedSerializedRequest | undefined;
  stack.add(
    () => (args) => {
      captured = args.request as CapturedSerializedRequest;
      return Promise.resolve({ response: {}, output: { $metadata: {} } });
    },
    {
      step: "build",
      name: "captureStoragePrefixEndpointMiddleware",
      priority: "low",
      override: true,
    },
  );

  const command = new GetObjectCommand({
    Bucket: clientBucket,
    Key: `${objectPrefix}/${ENDPOINT_PROBE_SEGMENT}`,
  });
  const handler = command.resolveMiddleware(stack, client.config, {});
  await handler({ input: command.input });

  if (!captured) {
    /* v8 ignore next -- build step always executes before short-circuit return */
    throw new Error("Failed to resolve S3 prefix endpoint URL");
  }

  const port = captured.port === undefined ? "" : `:${String(captured.port)}`;
  const basePath = captured.path.replace(
    new RegExp(`/${ENDPOINT_PROBE_SEGMENT}$`),
    "/",
  );
  return new URL(
    `${captured.protocol}//${captured.hostname}${port}${basePath}`,
  );
}
