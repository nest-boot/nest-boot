import { assertAuthPermissionSubset } from "../../core/utils/assert-auth-permission-subset.util.js";
import { OAUTH_OFFLINE_ACCESS } from "../constants/oauth-provider.constants.js";
import type { ResolvedOAuthProviderOptions } from "../types/resolved-oauth-provider-options.type.js";

/**
 * Validates resource policies and uniqueness at the current Nest global prefix.
 * @param provider - OAuth provider with resolved resource URLs.
 */
export function validateOAuthResources(
  provider: ResolvedOAuthProviderOptions,
): void {
  const paths = new Set<string>();
  for (const {
    identifier,
    allowedScopes,
    accessTokenTtl,
    refreshTokenTtl,
  } of provider.resources) {
    const resource = new URL(identifier);
    const loopback =
      resource.hostname === "localhost" ||
      resource.hostname === "[::1]" ||
      /^127(?:\.\d+){3}$/.test(resource.hostname);
    if (
      identifier.includes("?") ||
      identifier.includes("#") ||
      resource.username ||
      resource.password ||
      identifier.endsWith("/") ||
      (resource.protocol !== "https:" &&
        !(loopback && resource.protocol === "http:"))
    ) {
      throw new Error(
        "OAuth provider requires an HTTPS resource URL (HTTP on loopback only) without credentials, query, fragment or trailing slash",
      );
    }
    const path = resource.pathname.toLowerCase();
    if (paths.has(path)) {
      throw new Error("Duplicate OAuth resource path: " + path);
    }
    paths.add(path);
    for (const ttl of [accessTokenTtl, refreshTokenTtl]) {
      if (ttl !== undefined && (!Number.isSafeInteger(ttl) || ttl < 1)) {
        throw new Error(
          "OAuth resource TTL must be a positive integer in seconds",
        );
      }
    }
    if (allowedScopes) {
      assertAuthPermissionSubset(
        allowedScopes,
        [...provider.allowedPermissions, OAUTH_OFFLINE_ACCESS],
        "resource.allowedScopes",
        "OAuth scopes",
      );
    }
  }
}
