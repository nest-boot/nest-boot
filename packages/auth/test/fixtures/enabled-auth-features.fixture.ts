import type { AuthModuleOptions } from "../../src/core/interfaces/auth-module-options.interface.js";

const snapshots = new WeakMap<AuthModuleOptions, AuthModuleOptions>();

/**
 * Explicitly opts legacy behavior tests into their administrative and credential features.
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
  const workspaceEnabled = options.features?.workspace === true;
  const enabled: AuthModuleOptions = {
    ...options,
    features: {
      admin: true,
      ...options.features,
      apiKey: {
        system: true,
        user: true,
        workspace: workspaceEnabled,
        ...options.features?.apiKey,
      },
    },
  };
  snapshots.set(options, enabled);
  return enabled;
}
