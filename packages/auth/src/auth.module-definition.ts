import { ConfigurableModuleBuilder } from "@nest-boot/common";

import {
  BASE_MODULE_OPTIONS_TOKEN,
  RAW_OPTIONS_TOKEN,
} from "./auth.constants.js";
import { AuthOptionsModule } from "./auth-options.module.js";
import type { AuthFeatureOptions } from "./core/interfaces/auth-feature-options.interface.js";
import type { AuthModuleOptions } from "./core/interfaces/auth-module-options.interface.js";
import { authResolvers } from "./core/utils/auth-resolvers.util.js";

export const { ConfigurableModuleClass, OPTIONS_TYPE, ASYNC_OPTIONS_TYPE } =
  new ConfigurableModuleBuilder<Omit<AuthModuleOptions, "features">>({
    optionsInjectionToken: RAW_OPTIONS_TOKEN,
  })
    .setClassMethodName("forRoot")
    .setExtras<{ features?: AuthFeatureOptions }>(
      { features: undefined },
      (definition, { features }) => ({
        ...definition,
        imports: [
          ...(definition.imports ?? []),
          {
            module: AuthOptionsModule,
            global: true,
            providers: [
              {
                provide: BASE_MODULE_OPTIONS_TOKEN,
                inject: [RAW_OPTIONS_TOKEN],
                useFactory: (
                  options: Omit<AuthModuleOptions, "features">,
                ): AuthModuleOptions => ({
                  ...options,
                  features,
                }),
              },
            ],
            exports: [BASE_MODULE_OPTIONS_TOKEN],
          },
        ],
        providers: [
          ...(definition.providers ?? []),
          ...authResolvers(features),
        ],
      }),
    )
    .build({});
