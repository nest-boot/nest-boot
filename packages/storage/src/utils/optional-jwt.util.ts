import type { Abstract, InjectionToken } from "@nestjs/common";

import type { StorageJwtService } from "../interfaces/storage-jwt-service.interface.js";

const JWT_PACKAGE_SPECIFIER = "@nest-boot/jwt";
const MISSING_JWT_PACKAGE_PATTERN =
  /Cannot find (?:package|module) ['"]@nest-boot\/jwt['"]/;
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

/**
 * Checks whether a dynamic import failure indicates that `@nest-boot/jwt` itself is not installed
 * (while surfacing broken transitive imports inside an installed `@nest-boot/jwt`).
 * @param error - Thrown module resolution error.
 * @returns True when `@nest-boot/jwt` itself could not be found.
 */
function isMissingJwtPackageError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }
  const candidate = error as { code?: string; message?: string };
  return (
    (candidate.code === "ERR_MODULE_NOT_FOUND" ||
      candidate.code === "MODULE_NOT_FOUND") &&
    typeof candidate.message === "string" &&
    MISSING_JWT_PACKAGE_PATTERN.test(candidate.message)
  );
}

/** Nest injection token for optional `@nest-boot/jwt` integration. */
export const OPTIONAL_JWT_SERVICE_TOKEN: InjectionToken<StorageJwtService> =
  await resolveOptionalJwtServiceToken();
