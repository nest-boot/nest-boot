import type { ConfigService } from "@nest-boot/config";

import {
  DEFAULT_FILE_URL_EXPIRES_IN,
  DEFAULT_UPLOAD_TIMEOUT_MS,
} from "../file.constants.js";
import { DEFAULT_FILE_UPLOAD_LIMITS } from "../file-upload-limits.constants.js";
import type { FileModuleOptions } from "../interfaces/file-module-options.interface.js";
import { resolveS3Options } from "./resolve-s-3-options.util.js";

/**
 * Resolves and validates runtime `FileModuleOptions` from explicit options and `ConfigService`.
 * @param options - Explicit runtime file module options, if provided.
 * @param configService - Nest Boot ConfigService instance.
 * @returns Resolved file module options with S3, upload, and redirect defaults merged.
 */
export function resolveFileOptions(
  options: FileModuleOptions | undefined,
  configService: ConfigService,
): FileModuleOptions {
  const rawOptions = options ?? {};
  if (
    rawOptions.upload !== undefined &&
    (rawOptions.upload === null ||
      typeof rawOptions.upload !== "object" ||
      Array.isArray(rawOptions.upload))
  ) {
    throw new Error("File upload options must be an object");
  }
  if (
    rawOptions.redirect !== undefined &&
    (rawOptions.redirect === null ||
      typeof rawOptions.redirect !== "object" ||
      Array.isArray(rawOptions.redirect))
  ) {
    throw new Error("File redirect options must be an object");
  }

  const { redirect, upload } = rawOptions;
  if (
    redirect &&
    ("enabled" in redirect || "path" in redirect || "decorators" in redirect)
  ) {
    throw new Error(
      "Move redirect.enabled, redirect.path and redirect.decorators to the top-level fileRedirectController option",
    );
  }
  if (upload && "decorators" in upload) {
    throw new Error(
      "Move upload.decorators to the top-level temporaryFileUploadResolver option",
    );
  }
  if ("user" in rawOptions || "workspace" in rawOptions) {
    throw new Error(
      "Replace file user and workspace options with UserFileModule and WorkspaceFileModule imports",
    );
  }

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
