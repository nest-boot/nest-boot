import { RequestMethod } from "@nestjs/common";
import { ApplicationConfig } from "@nestjs/core";

/**
 * Checks whether a route path is excluded from NestJS's configured global prefix.
 * @param applicationConfig - NestJS application configuration
 * @param routePath - Candidate route path without global prefix
 * @param method - HTTP request method to match against exclude rules
 * @returns True when the route matches a global prefix exclude entry
 */
export function isGlobalPrefixExcluded(
  applicationConfig: ApplicationConfig | undefined,
  routePath: string,
  method: RequestMethod,
): boolean {
  const excludedRoutes = applicationConfig?.getGlobalPrefixOptions().exclude;
  if (!Array.isArray(excludedRoutes) || excludedRoutes.length === 0) {
    return false;
  }

  const normalizedPath = routePath.startsWith("/")
    ? routePath
    : `/${routePath}`;
  return excludedRoutes.some((route) => {
    const matchesMethod =
      route.requestMethod === RequestMethod.ALL ||
      route.requestMethod === method;
    if (!matchesMethod) {
      return false;
    }

    return route.pathRegex.test(normalizedPath);
  });
}
