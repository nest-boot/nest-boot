import type { ConfigService } from "@nest-boot/config";

import type { JwtModuleOptions } from "../interfaces/jwt-module-options.interface.js";
import type { ResolvedJwtOptions } from "../interfaces/resolved-jwt-options.interface.js";
import type { JwtAlgorithm } from "../types/jwt-algorithm.type.js";

const thirtyDays = 60 * 60 * 24 * 30;
const allowedAlgorithms = new Set<JwtAlgorithm>(["Ed25519", "ES256", "ES512"]);

/**
 * Resolves JWT runtime options from explicit options and `ConfigService`.
 * @param options - Explicit JWT module options, if provided.
 * @param configService - Nest Boot ConfigService instance.
 * @returns Normalized JWT signing and key rotation options.
 * @throws {Error} When `alg`, `rotationInterval`, or `gracePeriod` is invalid.
 */
export function resolveJwtOptions(
  options: JwtModuleOptions | undefined,
  configService: ConfigService,
): ResolvedJwtOptions {
  const rawOptions = options ?? {};
  const {
    alg = "Ed25519",
    rotationInterval = thirtyDays,
    gracePeriod = thirtyDays,
  } = rawOptions;
  const issuer = rawOptions.issuer ?? configService.get<string>("APP_URL");

  if (!allowedAlgorithms.has(alg)) {
    throw new Error("JWKS alg must be Ed25519, ES256, or ES512");
  }
  if (!Number.isSafeInteger(rotationInterval) || rotationInterval < 1) {
    throw new Error(
      "JWKS rotationInterval must be a positive number of seconds",
    );
  }
  if (!Number.isSafeInteger(gracePeriod) || gracePeriod < 0) {
    throw new Error(
      "JWKS gracePeriod must be a non-negative number of seconds",
    );
  }

  return {
    ...(issuer !== undefined ? { issuer } : {}),
    alg,
    rotationInterval,
    gracePeriod,
  };
}
