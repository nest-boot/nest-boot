import type { Abstract, InjectionToken } from "@nestjs/common";

import type { StorageJwtService } from "../interfaces/storage-jwt-service.interface.js";
import { isMissingJwtPackageError } from "./is-missing-jwt-package-error.util.js";

const JWT_PACKAGE_SPECIFIER = "@nest-boot/jwt";

const UNINSTALLED_JWT_SERVICE = Symbol("UNINSTALLED_JWT_SERVICE");

/**
 * Resolves the Nest injection token for optional `@nest-boot/jwt` `JwtService`.
 * @param loader - Async module loader (defaults to `import("@nest-boot/jwt")`).
 * @returns `JwtService` token when installed, or a private fallback symbol when omitted.
 */
export async function resolveOptionalJwtServiceToken(
  loader: () => Promise<{ JwtService: Abstract<StorageJwtService> }> = () =>
    import(JWT_PACKAGE_SPECIFIER) as Promise<{
      JwtService: Abstract<StorageJwtService>;
    }>,
): Promise<InjectionToken<StorageJwtService>> {
  try {
    const mod = await loader();
    return mod.JwtService;
  } catch (error) {
    if (isMissingJwtPackageError(error)) {
      return UNINSTALLED_JWT_SERVICE;
    }
    throw error;
  }
}

/** Nest injection token for optional `@nest-boot/jwt` integration. */
export const OPTIONAL_JWT_SERVICE_TOKEN: InjectionToken<StorageJwtService> =
  await resolveOptionalJwtServiceToken();
