import type { AuthModuleOptions } from "../interfaces/auth-module-options.interface.js";

/**
 * Resolves scoped API key `defaultPrefix` settings from explicit options.
 * @param options - Explicit API key options, if provided.
 * @returns API key options with scoped `defaultPrefix` values populated.
 */
export function resolveApiKeyOptions(
  options?: AuthModuleOptions["apiKey"],
): AuthModuleOptions["apiKey"] {
  if (!options) {
    return undefined;
  }

  return {
    ...options,
    user: {
      ...options.user,
      defaultPrefix: options.user?.defaultPrefix ?? "user_",
    },
    workspace: {
      ...options.workspace,
      defaultPrefix: options.workspace?.defaultPrefix ?? "ws_",
    },
    system: {
      ...options.system,
      defaultPrefix: options.system?.defaultPrefix ?? "sys_",
    },
  };
}
