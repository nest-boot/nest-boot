import { RequestContext } from "@nest-boot/request-context";

import { REQUEST_PERMISSIONS } from "../constants/resolve-request-permissions.constants.js";

/**
 * Invalidates the shared permission snapshot when the request identity changes.
 * @internal
 */
export function invalidateRequestPermissions(): void {
  if (RequestContext.isActive()) {
    RequestContext.set(REQUEST_PERMISSIONS, null);
  }
}
