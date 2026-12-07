import type { ConfigService } from "@nest-boot/config";

import type { JwtModuleOptions } from "../interfaces/jwt-module-options.interface.js";
import { resolveJwksOptions } from "./resolve-jwks-options.util.js";

/**
 * Resolves JWT module options from explicit options and `ConfigService`.
 * @param options - Explicit JWT module options, if provided.
 * @param configService - Nest Boot ConfigService instance.
 * @returns JWT module options with resolved `APP_URL` issuer fallback and validated JWKS settings.
 */
export function resolveJwtOptions(
  options: JwtModuleOptions | undefined,
  configService: ConfigService,
): JwtModuleOptions {
  const rawOptions = options ?? {};
  const jwks = resolveJwksOptions(rawOptions.jwks);
  const issuer = rawOptions.issuer ?? configService.get<string>("APP_URL");

  return {
    ...(issuer !== undefined ? { issuer } : {}),
    jwks,
  };
}
