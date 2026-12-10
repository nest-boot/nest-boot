import {
  DEFAULT_USER_PERMISSIONS,
  DEFAULT_USER_ROLES,
} from "../../core/constants/user.constants.js";
import type { AuthModuleOptions } from "../../core/interfaces/auth-module-options.interface.js";
import type { AuthModuleRoles } from "../../core/types/auth-module-roles.type.js";
import { resolveAuthFeatures } from "../../core/utils/resolve-auth-features.util.js";
import {
  DEFAULT_WORKSPACE_PERMISSIONS,
  DEFAULT_WORKSPACE_ROLES,
} from "../../workspace/constants/workspace.constants.js";

const enabledCatalogs = {
  user: new WeakMap<object, ReturnType<typeof resolveAuthCatalog>>(),
  workspace: new WeakMap<object, ReturnType<typeof resolveAuthCatalog>>(),
};

const disabledCatalogs: typeof enabledCatalogs = {
  user: new WeakMap(),
  workspace: new WeakMap(),
};
const emptyWorkspaceCatalog = Object.freeze({
  permissions: Object.freeze([] as string[]),
  roles: Object.freeze({}),
});

/**
 * Resolves one immutable catalog per scope configuration, shared by startup, services and abilities.
 * @param options - Authentication module configuration.
 * @param scope - Authorization scope to apply.
 * @returns Configured authorization catalog for the requested scope.
 */
export function resolveAuthCatalog(
  options: AuthModuleOptions,
  scope: "user" | "workspace",
): {
  readonly permissions: readonly string[];
  readonly roles: AuthModuleRoles;
} {
  const enabled = resolveAuthFeatures(options).workspace;
  if (scope === "workspace" && !enabled) {
    return emptyWorkspaceCatalog;
  }
  const catalogs = enabled ? enabledCatalogs : disabledCatalogs;
  const defaults =
    scope === "user"
      ? { permissions: DEFAULT_USER_PERMISSIONS, roles: DEFAULT_USER_ROLES }
      : {
          permissions: DEFAULT_WORKSPACE_PERMISSIONS,
          roles: DEFAULT_WORKSPACE_ROLES,
        };
  const configured = options[scope];
  const key = configured ?? defaults.roles;
  const cached = catalogs[scope].get(key);
  if (cached) {
    return cached;
  }
  const builtInRoles: AuthModuleRoles = enabled
    ? defaults.roles
    : Object.fromEntries(
        Object.entries(defaults.roles as AuthModuleRoles).map(
          ([role, permissions]) => [
            role,
            permissions.filter(
              (permission) => !permission.startsWith("workspace:"),
            ),
          ],
        ),
      );
  const roleNames = new Set([
    ...Object.keys(builtInRoles),
    ...Object.keys(configured?.roles ?? {}),
  ]);
  const catalog = Object.freeze({
    permissions: Object.freeze([
      ...new Set([
        ...(enabled
          ? defaults.permissions
          : defaults.permissions.filter(
              (permission) => !permission.startsWith("workspace:"),
            )),
        ...(configured?.permissions ?? []),
      ]),
    ]),
    roles: Object.freeze(
      Object.fromEntries(
        [...roleNames].map((role) => [
          role,
          Object.freeze([
            ...new Set([
              ...(Object.hasOwn(builtInRoles, role) ? builtInRoles[role] : []),
              ...(configured?.roles && Object.hasOwn(configured.roles, role)
                ? (configured.roles[role] ?? [])
                : []),
            ]),
          ]),
        ]),
      ),
    ),
  });
  catalogs[scope].set(key, catalog);
  return catalog;
}
