import { RequestMethod } from "@nestjs/common";
import type { ApplicationConfig } from "@nestjs/core";

/**
 * Resolves a protected controller path with the Nest prefix and exclusions.
 * @param basePath - Controller route relative to the global prefix.
 * @param applicationConfig - Host application's route configuration
 * @returns Public OAuth resource path
 * @internal
 */
export function resolveOAuthResourcePath(
  basePath: string,
  applicationConfig?: ApplicationConfig,
): string {
  const routePath = basePath.startsWith("/") ? basePath : `/${basePath}`;
  const path = `/${basePath.replace(/^\/+|\/+$/g, "")}`;
  const prefix = applicationConfig?.getGlobalPrefix().replace(/^\/+|\/+$/g, "");
  const excluded = applicationConfig
    ?.getGlobalPrefixOptions()
    .exclude?.some(
      (route) =>
        route.requestMethod === RequestMethod.ALL &&
        route.pathRegex.test(routePath),
    );
  return prefix && !excluded ? `/${prefix}${path === "/" ? "" : path}` : path;
}
