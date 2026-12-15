import { ConfigurableModuleBuilder } from "@nest-boot/common";
import { JwtModule, JwtService } from "@nest-boot/jwt";

import {
  BASE_MODULE_OPTIONS_TOKEN,
  RAW_OPTIONS_TOKEN,
} from "./auth.constants.js";
import type { AuthModuleOptions } from "./core/interfaces/auth-module-options.interface.js";
import type { AuthModuleExtrasOptions } from "./core/types/auth-module-extras-options.type.js";
import { authResolvers } from "./core/utils/auth-resolvers.util.js";
import { OAUTH_JWT } from "./oauth-provider/constants/oauth-provider.constants.js";
import { jwt } from "./oauth-provider/utils/jwt.util.js";

export const { ConfigurableModuleClass, OPTIONS_TYPE, ASYNC_OPTIONS_TYPE } =
  new ConfigurableModuleBuilder<
    Omit<AuthModuleOptions, keyof AuthModuleExtrasOptions>
  >({
    optionsInjectionToken: RAW_OPTIONS_TOKEN,
  })
    .setClassMethodName("forRoot")
    .setExtras<AuthModuleExtrasOptions>(
      { features: undefined },
      (authModule, { features = {} }, authOptionsModule) => {
        authOptionsModule.providers = [
          ...(authOptionsModule.providers ?? []),
          {
            provide: BASE_MODULE_OPTIONS_TOKEN,
            inject: [RAW_OPTIONS_TOKEN],
            useFactory: (
              options: Omit<AuthModuleOptions, keyof AuthModuleExtrasOptions>,
            ): AuthModuleOptions => ({ ...options, features }),
          },
        ];
        authOptionsModule.exports = [
          ...(authOptionsModule.exports ?? []),
          BASE_MODULE_OPTIONS_TOKEN,
        ];
        if (features.oauthProvider) {
          authOptionsModule.imports = [
            ...(authOptionsModule.imports ?? []),
            JwtModule,
          ];
          authOptionsModule.providers.push({
            provide: OAUTH_JWT,
            inject: [JwtService],
            useFactory: jwt,
          });
          authOptionsModule.exports.push(OAUTH_JWT);
        }
        return {
          ...authModule,
          providers: [
            ...(authModule.providers ?? []),
            ...authResolvers(features),
          ],
        };
      },
    )
    .build({});
