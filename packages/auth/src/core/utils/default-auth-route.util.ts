import type { ApplicationConfig } from "@nestjs/core";

/**
 * Chooses the default route before Nest applies its global prefix.
 * @param applicationConfig - Host application routing configuration.
 * @returns The relative path to register with Nest.
 * @internal
 */
export function defaultAuthRoute(
  applicationConfig?: ApplicationConfig,
): string {
  return applicationConfig?.getGlobalPrefix().replace(/^\/+|\/+$/g, "")
    ? "/auth"
    : "/api/auth";
}
