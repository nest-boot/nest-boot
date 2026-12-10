import type { AuthFeatureOptions } from "../interfaces/auth-feature-options.interface.js";
import type { AuthModuleOptions } from "../interfaces/auth-module-options.interface.js";

/**
 * Combines runtime settings with the switches used to select resolver classes.
 * @param raw - Injected runtime settings.
 * @param switches - Features selected at registration.
 * @returns Auth configuration for services and entity registration.
 */
export function applyAuthFeatureOptions(
  raw: AuthModuleOptions,
  switches: AuthFeatureOptions,
): AuthModuleOptions {
  return {
    ...raw,
    admin: switches.admin,
    workspace: { ...raw.workspace, enabled: switches.workspace?.enabled },
    apiKey: {
      ...raw.apiKey,
      enabled: switches.apiKey?.enabled,
      user: { ...raw.apiKey?.user, enabled: switches.apiKey?.user?.enabled },
      workspace: {
        ...raw.apiKey?.workspace,
        enabled: switches.apiKey?.workspace?.enabled,
      },
      system: {
        ...raw.apiKey?.system,
        enabled: switches.apiKey?.system?.enabled,
      },
    },
  };
}
