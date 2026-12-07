import type { ConfigService } from "@nest-boot/config";

import type { CryptModuleOptions } from "../interfaces/crypt-module-options.interface.js";

/**
 * Resolves crypt module options from explicit options and `ConfigService`.
 * @param options - Explicit crypt module options, if provided.
 * @param configService - Nest Boot ConfigService instance.
 * @returns Crypt module options with `ConfigService` secret fallback applied.
 */
export function resolveCryptOptions(
  options: CryptModuleOptions | undefined,
  configService: ConfigService,
): CryptModuleOptions {
  const rawOptions = options ?? {};
  const secret =
    rawOptions.secret ??
    configService.get<string>("CRYPT_SECRET") ??
    configService.get<string>("APP_SECRET");

  return {
    ...rawOptions,
    ...(secret !== undefined ? { secret } : {}),
  };
}
