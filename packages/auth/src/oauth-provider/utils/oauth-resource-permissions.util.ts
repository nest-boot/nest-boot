import { intersectPermissions } from "../../common/utils/intersect-permissions.util.js";
import type { OAuthResourceOptions } from "../interfaces/oauth-resource-options.interface.js";

/**
 * Limits workspace permissions to the resource policy, excluding protocol scopes.
 * @param allowed - Provider-wide workspace permissions.
 * @param resource - Registered resource policy.
 * @returns Delegable workspace permissions for the resource.
 */
export function oauthResourcePermissions(
  allowed: readonly string[],
  resource: OAuthResourceOptions,
): string[] {
  return resource.allowedScopes
    ? intersectPermissions(allowed, resource.allowedScopes)
    : [...allowed];
}
