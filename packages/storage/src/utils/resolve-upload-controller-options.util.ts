import type { DynamicControllerOptions } from "@nest-boot/common";

import type { StorageModuleOptions } from "../interfaces/storage-module-options.interface.js";
import { assertClassDecorators } from "./assert-class-decorators.util.js";
import {
  DEFAULT_STORAGE_UPLOAD_PATH,
  resolveStorageRoutePath,
} from "./resolve-storage-route-path.util.js";

/**
 * Resolves the dynamic controller configuration for REST temporary file uploads.
 * @param options - Storage module options, when provided.
 * @returns Dynamic controller mount options; disabled unless `upload.enabled` is true.
 */
export function resolveUploadControllerOptions(
  options?: StorageModuleOptions,
): DynamicControllerOptions {
  const upload = options?.upload;
  if (!upload?.enabled) {
    return { enabled: false };
  }
  const path = resolveStorageRoutePath(
    upload.path,
    DEFAULT_STORAGE_UPLOAD_PATH,
    "upload",
  );
  const decorators = upload.decorators ?? [];
  assertClassDecorators(decorators, "upload");
  return { path, decorators };
}
