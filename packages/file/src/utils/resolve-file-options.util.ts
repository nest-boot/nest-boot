import type { ConfigService } from "@nest-boot/config";

import {
  DEFAULT_FILE_URL_EXPIRES_IN,
  DEFAULT_UPLOAD_TIMEOUT_MS,
} from "../constants/storage.constants.js";
import { DEFAULT_FILE_UPLOAD_LIMITS } from "../file-upload-limits.constants.js";
import type { FileModuleOptions } from "../interfaces/file-module-options.interface.js";
import { resolveRedirectControllerOptions } from "./resolve-redirect-controller-options.util.js";
import { resolveS3Options } from "./resolve-s-3-options.util.js";
import { resolveUploadResolverOptions } from "./resolve-upload-resolver-options.util.js";

/**
 * Resolves and validates `FileModuleOptions` from explicit options and `ConfigService`.
 * @param options - Explicit file module options, if provided.
 * @param configService - Nest Boot ConfigService instance.
 * @returns Resolved file module options with S3, upload, and redirect defaults merged.
 */
export function resolveFileOptions(
  options: FileModuleOptions | undefined,
  configService: ConfigService,
): FileModuleOptions {
  const rawOptions = options ?? {};
  const uploadResolver = resolveUploadResolverOptions(rawOptions.upload);
  const redirectController = resolveRedirectControllerOptions(rawOptions);

  return {
    ...rawOptions,
    s3: resolveS3Options(rawOptions.s3, configService),
    upload: {
      ...rawOptions.upload,
      expiresIn: rawOptions.upload?.expiresIn ?? DEFAULT_FILE_URL_EXPIRES_IN,
      timeout: rawOptions.upload?.timeout ?? DEFAULT_UPLOAD_TIMEOUT_MS,
      limits: rawOptions.upload?.limits ?? [...DEFAULT_FILE_UPLOAD_LIMITS],
      decorators: uploadResolver.decorators,
    },
    redirect:
      redirectController.enabled === false
        ? { enabled: false }
        : {
            ...rawOptions.redirect,
            expiresIn:
              rawOptions.redirect?.expiresIn ?? DEFAULT_FILE_URL_EXPIRES_IN,
            path: redirectController.path as string,
            decorators: redirectController.decorators,
          },
  };
}
