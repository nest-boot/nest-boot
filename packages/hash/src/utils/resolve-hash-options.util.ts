import type { ConfigService } from "@nest-boot/config";

import type { HashModuleOptions } from "../interfaces/hash-module-options.interface.js";

/**
 * Resolves hash module options from explicit options and `ConfigService`.
 * @param options - Explicit hash module options, if provided.
 * @param configService - Nest Boot ConfigService instance.
 * @returns Hash module options with `ConfigService` secret fallback applied.
 */
export function resolveHashOptions(
  options: HashModuleOptions | undefined,
  configService: ConfigService,
): HashModuleOptions {
  const rawOptions = options ?? {};
  const secret =
    rawOptions.secret ??
    configService.get<string>("HASH_SECRET") ??
    configService.get<string>("APP_SECRET");

  return {
    ...rawOptions,
    ...(secret !== undefined ? { secret } : {}),
  };
}
