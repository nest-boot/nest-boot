import { createDynamicResolver } from "@nest-boot/graphql";
import type { Type } from "@nestjs/common";

import { MODULE_OPTIONS_TOKEN } from "../../auth.constants.js";
import type { AuthModuleOptions } from "../../core/interfaces/auth-module-options.interface.js";
import { resolveAuthFeatures } from "../../core/utils/resolve-auth-features.util.js";

/**
 * Exposes a resolver when its authentication feature is enabled.
 * @param resolver - The Nest resolver class.
 * @param feature - The required authentication feature.
 * @returns The resolver's entry and configuration providers.
 */
export function featureResolverProviders(
  resolver: Type<object>,
  feature: keyof ReturnType<typeof resolveAuthFeatures>,
) {
  const entry = createDynamicResolver(resolver, {
    inject: [MODULE_OPTIONS_TOKEN],
    useFactory: (options: AuthModuleOptions) => ({
      enabled: resolveAuthFeatures(options)[feature],
    }),
  });
  return [{ provide: resolver, useClass: entry.resolver }, entry.provider];
}
