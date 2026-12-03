import { type DynamicControllerOptions, Public } from "@nest-boot/common";

import type { FileModuleOptions } from "../interfaces/file-module-options.interface.js";
import { assertClassDecorators } from "./assert-class-decorators.util.js";
import { resolveDownloadPath } from "./resolve-download-path.util.js";

/**
 * Resolves the dynamic controller configuration for signed downloads.
 * @param options - File module options, when provided.
 * @returns Dynamic controller mount options; honors the explicit redirect switch.
 */
export function resolveRedirectControllerOptions(
  options?: FileModuleOptions,
): DynamicControllerOptions {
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
  return { path, decorators };
}
