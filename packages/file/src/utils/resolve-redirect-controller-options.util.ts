import { type DynamicControllerOptions, Public } from "@nest-boot/common";

import type { FileJwtService } from "../interfaces/file-jwt-service.interface.js";
import type { FileModuleOptions } from "../interfaces/file-module-options.interface.js";
import { assertClassDecorators } from "./assert-class-decorators.util.js";
import { resolveDownloadPath } from "./resolve-download-path.util.js";

/**
 * Resolves the dynamic controller configuration for signed downloads.
 * @param options - File module options, when provided.
 * @param jwt - Optional JWT signer/verifier registered by the host application.
 * @returns Dynamic controller mount options; disables the controller when disabled or without JWT.
 */
export function resolveRedirectControllerOptions(
  options?: FileModuleOptions,
  jwt?: FileJwtService,
): DynamicControllerOptions {
  if (options && "download" in options) {
    throw new Error("Use redirect instead of download in FileModuleOptions");
  }
  const redirect = options?.redirect;
  if (
    redirect !== undefined &&
    (redirect === null ||
      typeof redirect !== "object" ||
      Array.isArray(redirect))
  ) {
    throw new Error("File redirect options must be an object");
  }
  if (redirect?.enabled === false) {
    return { enabled: false };
  }
  const path = resolveDownloadPath(redirect?.path);
  const { decorators = [Public()] } = redirect ?? {};
  assertClassDecorators(decorators, "redirect");
  if (!jwt) {
    return { enabled: false };
  }
  return { path, decorators };
}
