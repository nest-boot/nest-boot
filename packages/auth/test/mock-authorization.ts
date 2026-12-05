import { RequestContext } from "@nest-boot/request-context";
import { afterEach, vi } from "vitest";

import { AuthAbility } from "../src/common/auth.ability.js";
import * as assertCanGrantPermissionsUtil from "../src/common/utils/assert-can-grant-permissions.util.js";
import * as authorizeUtil from "../src/common/utils/authorize.util.js";
import * as canUtil from "../src/common/utils/can.util.js";
import * as canGrantPermissionsUtil from "../src/common/utils/can-grant-permissions.util.js";
import * as getAuthAbilityUtil from "../src/common/utils/get-auth-ability.util.js";
import * as assertCurrentSessionUtil from "../src/core/utils/assert-current-session.util.js";
import * as assertCurrentUserUtil from "../src/core/utils/assert-current-user.util.js";
import * as assertCurrentWorkspaceUtil from "../src/core/utils/assert-current-workspace.util.js";
import * as assertCurrentWorkspaceMemberUtil from "../src/core/utils/assert-current-workspace-member.util.js";
import * as assertUserSessionUtil from "../src/core/utils/assert-user-session.util.js";

/**
 * Isolates persistence tests from authorization; boundary tests restore the relevant check.
 * @returns Spies for permission checks and authorization enforcement.
 */
export function mockAuthorization() {
  const permissiveAbility = new AuthAbility([
    { action: "manage", subject: "all" },
  ]);
  return {
    can: vi.spyOn(canUtil, "can").mockClear().mockReturnValue(true),
    authorize: vi
      .spyOn(authorizeUtil, "authorize")
      .mockClear()
      .mockImplementation(() => undefined),
    getAuthAbility: vi
      .spyOn(getAuthAbilityUtil, "getAuthAbility")
      .mockClear()
      .mockImplementation(
        () =>
          (RequestContext.isActive()
            ? RequestContext.get(AuthAbility)
            : undefined) ?? permissiveAbility,
      ),
    assertCurrentUser: vi
      .spyOn(assertCurrentUserUtil, "assertCurrentUser")
      .mockClear()
      .mockImplementation(() => undefined),
    assertCurrentSession: vi
      .spyOn(assertCurrentSessionUtil, "assertCurrentSession")
      .mockClear()
      .mockImplementation(() => undefined),
    assertUserSession: vi
      .spyOn(assertUserSessionUtil, "assertUserSession")
      .mockClear()
      .mockImplementation(() => undefined),
    assertCurrentWorkspace: vi
      .spyOn(assertCurrentWorkspaceUtil, "assertCurrentWorkspace")
      .mockClear()
      .mockImplementation(() => undefined),
    assertCurrentWorkspaceMember: vi
      .spyOn(assertCurrentWorkspaceMemberUtil, "assertCurrentWorkspaceMember")
      .mockClear()
      .mockImplementation(() => undefined),
    canGrantPermissions: vi
      .spyOn(canGrantPermissionsUtil, "canGrantPermissions")
      .mockClear()
      .mockReturnValue(true),
    assertCanGrantPermissions: vi
      .spyOn(assertCanGrantPermissionsUtil, "assertCanGrantPermissions")
      .mockClear()
      .mockImplementation(() => undefined),
  };
}
/** Restores real checks for integration and authorization-boundary tests. */
export function restoreAuthorization(): void {
  for (const check of [
    canUtil.can,
    authorizeUtil.authorize,
    getAuthAbilityUtil.getAuthAbility,
    assertCurrentUserUtil.assertCurrentUser,
    assertCurrentSessionUtil.assertCurrentSession,
    assertUserSessionUtil.assertUserSession,
    assertCurrentWorkspaceUtil.assertCurrentWorkspace,
    assertCurrentWorkspaceMemberUtil.assertCurrentWorkspaceMember,
    canGrantPermissionsUtil.canGrantPermissions,
    assertCanGrantPermissionsUtil.assertCanGrantPermissions,
  ]) {
    if (vi.isMockFunction(check)) {
      check.mockRestore();
    }
  }
}
afterEach(restoreAuthorization);
