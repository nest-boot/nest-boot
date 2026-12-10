import { Public } from "@nest-boot/common";

import type { FileRedirectControllerOptions } from "../interfaces/file-redirect-controller-options.interface.js";
import { assertClassDecorators } from "./assert-class-decorators.util.js";
import { resolveDownloadPath } from "./resolve-download-path.util.js";

/**
 * Resolves and validates controller mount options for signed file downloads.
 * @param options - Synchronous redirect controller options, or `false` to disable.
 * @returns Normalized `{ path, decorators }`, or `null` when disabled.
 */
export function resolveRedirectControllerOptions(
  options?: false | FileRedirectControllerOptions,
): { path: string; decorators: readonly ClassDecorator[] } | null {
  if (options === false) {
    return null;
  }
  if (
    options !== undefined &&
    (options === null || typeof options !== "object" || Array.isArray(options))
  ) {
    throw new Error("File redirect options must be an object");
  }
  const path = resolveDownloadPath(options?.path);
  const { decorators = [Public()] } = options ?? {};
  assertClassDecorators(decorators, "redirect");
  return { path, decorators };
}
