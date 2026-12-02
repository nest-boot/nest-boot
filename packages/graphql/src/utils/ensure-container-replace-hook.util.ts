import type { InjectionToken } from "@nestjs/common";
import { NestContainer } from "@nestjs/core";

import {
  injectableOverridesByModules,
  overriddenProviderTokensByModules,
} from "../constants/create-dynamic-resolver.constants.js";
import type { InjectableReplaceOptions } from "../types/injectable-replace-options.type.js";

let containerReplaceHookInstalled = false;

/**
 * Records `@nestjs/testing` overrides (`overrideProvider`, `overrideGuard`,
 * `overrideInterceptor`, `overridePipe`, `overrideFilter`) per container in `WeakMap`s
 * so dynamically attached enhancers and overridden resolver providers work seamlessly.
 */
export function ensureContainerReplaceHook(): void {
  if (containerReplaceHookInstalled) {
    return;
  }
  const proto = NestContainer.prototype as unknown as {
    replace: (
      this: NestContainer,
      toReplace: unknown,
      options: InjectableReplaceOptions,
    ) => void;
  };
  const replaceFn = proto.replace;
  containerReplaceHookInstalled = true;
  proto.replace = function (
    this: NestContainer,
    toReplace: unknown,
    options: InjectableReplaceOptions,
  ): void {
    const modules = this.getModules();
    if (options.isProvider) {
      let overriddenTokens = overriddenProviderTokensByModules.get(modules);
      if (!overriddenTokens) {
        overriddenTokens = new Set();
        overriddenProviderTokensByModules.set(modules, overriddenTokens);
      }
      overriddenTokens.add(toReplace as InjectionToken);
    } else {
      let overrides = injectableOverridesByModules.get(modules);
      if (!overrides) {
        overrides = new Map();
        injectableOverridesByModules.set(modules, overrides);
      }
      overrides.set(toReplace, options);
    }
    replaceFn.call(this, toReplace, options);
  };
}
