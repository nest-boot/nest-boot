import type { BetterAuthOptions } from "better-auth";

import type { AuthModuleOptions } from "../interfaces/auth-module-options.interface.js";

/**
 * Copies supported module options into the Better Auth configuration.
 * @param target - Object that receives the configuration.
 * @param source - Source value to read from.
 */
export function copyBetterAuthOptions(
  target: BetterAuthOptions,
  source: AuthModuleOptions,
): void {
  if (source.session !== undefined) {
    target.session = source.session;
  }
  if (source.trustedOrigins !== undefined) {
    target.trustedOrigins = source.trustedOrigins;
  }
}
