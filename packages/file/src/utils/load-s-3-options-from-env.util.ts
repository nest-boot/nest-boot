import type { FileS3Options } from "../interfaces/file-s-3-options.interface.js";
import { parseBoolean } from "./parse-boolean.util.js";

/**
 * Loads storage configuration with explicit options overriding the environment.
 * @param options - Configuration for this operation.
 * @returns Storage options derived from environment variables and explicit options.
 */
export function loadS3OptionsFromEnv(
  options: FileS3Options = {},
): FileS3Options {
  const accessKeyId = options.accessKeyId ?? process.env.S3_ACCESS_KEY_ID;
  const bucket = options.bucket ?? process.env.S3_BUCKET;
  const bucketEndpoint =
    options.bucketEndpoint ?? parseBoolean(process.env.S3_BUCKET_ENDPOINT);
  const endpointUrl = options.endpointUrl ?? process.env.S3_ENDPOINT_URL;
  const forcePathStyle =
    options.forcePathStyle ?? parseBoolean(process.env.S3_FORCE_PATH_STYLE);
  const region = options.region ?? process.env.S3_REGION;
  const internalBucketEndpoint =
    options.internalBucketEndpoint ??
    parseBoolean(process.env.S3_INTERNAL_BUCKET_ENDPOINT);
  const internalEndpointUrl =
    options.internalEndpointUrl ?? process.env.S3_INTERNAL_ENDPOINT_URL;
  const rootPath = options.rootPath ?? process.env.S3_ROOT_PATH;
  const secretAccessKey =
    options.secretAccessKey ?? process.env.S3_SECRET_ACCESS_KEY;

  return {
    ...(accessKeyId ? { accessKeyId } : {}),
    ...(bucket ? { bucket } : {}),
    ...(bucketEndpoint === undefined ? {} : { bucketEndpoint }),
    ...(endpointUrl ? { endpointUrl } : {}),
    ...(forcePathStyle === undefined ? {} : { forcePathStyle }),
    ...(internalBucketEndpoint === undefined ? {} : { internalBucketEndpoint }),
    ...(internalEndpointUrl ? { internalEndpointUrl } : {}),
    ...(region ? { region } : {}),
    ...(rootPath ? { rootPath } : {}),
    ...(secretAccessKey ? { secretAccessKey } : {}),
  };
}
