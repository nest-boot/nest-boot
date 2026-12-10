import { ConfigurableModuleBuilder } from "@nest-boot/common";

import { BASE_MODULE_OPTIONS_TOKEN as AUTH_BASE_OPTIONS_TOKEN } from "./auth.constants.js";
import { AuthCoreModule } from "./auth-core.module.js";
import type { AuthModuleExtras } from "./core/interfaces/auth-module-extras.interface.js";
import type { AuthModuleOptions } from "./core/interfaces/auth-module-options.interface.js";
import { createAuthFeaturesModule } from "./core/utils/create-auth-features-module.util.js";

export const {
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN: BASE_MODULE_OPTIONS_TOKEN,
  OPTIONS_TYPE,
  ASYNC_OPTIONS_TYPE,
} = new ConfigurableModuleBuilder<Omit<AuthModuleOptions, "features">>({
  optionsInjectionToken: AUTH_BASE_OPTIONS_TOKEN,
})
  .setClassMethodName("forRoot")
  .setExtras<AuthModuleExtras>(
    { features: undefined },
    (definition, extras) => ({
      ...definition,
      imports: [
        ...(definition.imports ?? []),
        createAuthFeaturesModule(extras.features, AuthCoreModule),
      ],
    }),
  )
  .build();
