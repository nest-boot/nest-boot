import type { ConfigService } from "@nest-boot/config";

import type { FileS3Options } from "../interfaces/file-s-3-options.interface.js";
import { parseBoolean } from "./parse-boolean.util.js";

/**
 * Resolves storage configuration from `ConfigService` with explicit options overriding defaults.
 * @param options - Explicit S3 options, if provided.
 * @param configService - Nest Boot ConfigService instance.
 * @returns Storage options derived from `ConfigService` and explicit options.
 */
export function resolveS3Options(
  options: FileS3Options | undefined,
  configService: ConfigService,
): FileS3Options {
  const rawOptions = options ?? {};
  const accessKeyId =
    rawOptions.accessKeyId ?? configService.get("S3_ACCESS_KEY_ID");
  const bucket = rawOptions.bucket ?? configService.get("S3_BUCKET");
  const bucketEndpoint =
    rawOptions.bucketEndpoint ??
    parseBoolean(configService.get("S3_BUCKET_ENDPOINT"));
  const endpointUrl =
    rawOptions.endpointUrl ?? configService.get("S3_ENDPOINT_URL");
  const forcePathStyle =
    rawOptions.forcePathStyle ??
    parseBoolean(configService.get("S3_FORCE_PATH_STYLE"));
  const region = rawOptions.region ?? configService.get("S3_REGION");
  const internalBucketEndpoint =
    rawOptions.internalBucketEndpoint ??
    parseBoolean(configService.get("S3_INTERNAL_BUCKET_ENDPOINT"));
  const internalEndpointUrl =
    rawOptions.internalEndpointUrl ??
    configService.get("S3_INTERNAL_ENDPOINT_URL");
  const rootPath = rawOptions.rootPath ?? configService.get("S3_ROOT_PATH");
  const secretAccessKey =
    rawOptions.secretAccessKey ?? configService.get("S3_SECRET_ACCESS_KEY");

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
