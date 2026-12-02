import type { DynamicControllerOptions } from "@nest-boot/common";

import type { FileModuleOptions } from "../interfaces/file-module-options.interface.js";
import { assertClassDecorators } from "./assert-class-decorators.util.js";
import {
  DEFAULT_STORAGE_UPLOAD_PATH,
  resolveStorageRoutePath,
} from "./resolve-storage-route-path.util.js";

/**
 * Resolves the dynamic controller configuration for REST temporary file uploads.
 * @param options - Storage module options, when provided.
 * @returns Dynamic controller mount options; disabled unless `upload.rest.enabled` is true.
 */
export function resolveUploadControllerOptions(
  options?: FileModuleOptions,
): DynamicControllerOptions {
  const rest = options?.upload?.rest;
  if (!rest?.enabled) {
    return { enabled: false };
  }
  const path = resolveStorageRoutePath(
    rest.path,
    DEFAULT_STORAGE_UPLOAD_PATH,
    "upload",
  );
  const decorators = rest.decorators ?? [];
  assertClassDecorators(decorators, "upload");
  return { path, decorators };
}
