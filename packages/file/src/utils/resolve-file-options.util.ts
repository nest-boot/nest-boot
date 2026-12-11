import type { ConfigService } from "@nest-boot/config";

import {
  DEFAULT_FILE_URL_EXPIRES_IN,
  DEFAULT_UPLOAD_TIMEOUT_MS,
} from "../file.constants.js";
import { DEFAULT_FILE_UPLOAD_LIMITS } from "../file-upload-limits.constants.js";
import type { FileModuleOptions } from "../interfaces/file-module-options.interface.js";
import { resolveS3Options } from "./resolve-s-3-options.util.js";

/**
 * Resolves runtime `FileModuleOptions` from explicit options and `ConfigService`.
 * @param options - Explicit runtime file module options, if provided.
 * @param configService - Nest Boot ConfigService instance.
 * @returns Resolved file module options with S3, upload, and redirect defaults merged.
 */
export function resolveFileOptions(
  options: FileModuleOptions | undefined,
  configService: ConfigService,
): FileModuleOptions {
  const rawOptions = options ?? {};
  return {
    ...rawOptions,
    s3: resolveS3Options(rawOptions.s3, configService),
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
}
