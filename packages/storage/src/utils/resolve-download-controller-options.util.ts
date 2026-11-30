import { type DynamicControllerOptions, Public } from "@nest-boot/common";

import type { StorageJwtService } from "../interfaces/storage-jwt-service.interface.js";
import type { StorageModuleOptions } from "../interfaces/storage-module-options.interface.js";
import { assertClassDecorators } from "./assert-class-decorators.util.js";
import {
  DEFAULT_STORAGE_DOWNLOAD_PATH,
  resolveStorageRoutePath,
} from "./resolve-storage-route-path.util.js";

/**
 * Resolves the dynamic controller configuration for signed downloads.
 * @param options - Storage module options, when provided.
 * @param jwt - Optional JWT signer/verifier registered by the host application.
 * @returns Dynamic controller mount options; disables the controller when disabled or without JWT.
 */
export function resolveDownloadControllerOptions(
  options?: StorageModuleOptions,
  jwt?: StorageJwtService,
): DynamicControllerOptions {
  const download = options?.download;
  if (download?.enabled === false) {
    return { enabled: false };
  }
  const path = resolveStorageRoutePath(
    download?.path,
    DEFAULT_STORAGE_DOWNLOAD_PATH,
    "download",
  );
  const decorators = download?.decorators ?? [Public()];
  assertClassDecorators(decorators, "download");
  if (!jwt) {
    return { enabled: false };
  }
  return { path, decorators };
}
