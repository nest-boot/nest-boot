import { ForbiddenException } from "@nestjs/common";

import type { AuthModuleOptions } from "../../core/interfaces/auth-module-options.interface.js";
import { assertPermissionCeiling } from "./assert-permission-ceiling.util.js";
import { resolveRequestPermissions } from "./resolve-request-permissions.util.js";

/**
 * Rejects access to or delegation of keys broader than the authenticating credential.
 * @param options - Authentication module configuration.
 * @param requested - Requested grants to validate.
 * @internal
 */
export function assertApiKeyPermissionCeiling(
  options: AuthModuleOptions,
  requested: readonly string[],
): void {
  const ceiling = resolveRequestPermissions(options).apiKey;
  if (ceiling !== null && !requested.length) {
    throw new ForbiddenException(
      "Unrestricted API keys exceed authenticating API key permissions",
    );
  }
  if (ceiling !== null) {
    assertPermissionCeiling(
      requested,
      ceiling,
      "API key permissions exceed authenticating API key permissions",
    );
  }
}
