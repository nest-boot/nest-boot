import type { AuthModuleOptions } from "../../src/core/interfaces/auth-module-options.interface.js";

const snapshots = new WeakMap<AuthModuleOptions, AuthModuleOptions>();

/**
 * Explicitly opts service tests into their administrative and credential features.
 * @param options - Test-specific authentication options and overrides.
 * @returns Options with the required features enabled, preserving explicit opt-outs.
 */
export function withAuthTestFeatures<Options extends AuthModuleOptions>(
  options: Options = {} as Options,
): AuthModuleOptions {
  const cached = snapshots.get(options);
  if (cached) {
    return cached;
  }
  const enabled = {
    ...options,
    features: {
      admin: { enabled: true },
      ...options.features,
      apiKey: {
        system: { enabled: true },
        user: { enabled: true },
        workspace: { enabled: options.features?.workspace?.enabled === true },
        ...options.features?.apiKey,
      },
    },
  };
  snapshots.set(options, enabled);
  return enabled;
}
