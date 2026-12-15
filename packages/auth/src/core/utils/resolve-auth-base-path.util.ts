import { RequestMethod } from "@nestjs/common";
import type { ApplicationConfig } from "@nestjs/core";

import { defaultAuthRoute } from "./default-auth-route.util.js";

/**
 * Resolves the auth route using the same prefix and exclusions as Nest middleware.
 * @param basePath - Optional route relative to the global prefix.
 * @param applicationConfig - Host application's route configuration
 * @returns Effective Better Auth base path
 * @internal
 */
export function resolveAuthBasePath(
  basePath?: string,
  applicationConfig?: ApplicationConfig,
): string {
  basePath ??= defaultAuthRoute(applicationConfig);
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
