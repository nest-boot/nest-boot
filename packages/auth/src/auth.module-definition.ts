import { ConfigurableModuleBuilder } from "@nest-boot/common";
import { DatabaseModule } from "@nest-boot/database";
import { GraphQLModule } from "@nest-boot/graphql";
import { JwtModule, JwtService } from "@nest-boot/jwt";

import {
  BASE_MODULE_OPTIONS_TOKEN,
  RAW_OPTIONS_TOKEN,
} from "./auth.constants.js";
import { authEntityMap } from "./core/constants/auth-entity-map.constants.js";
import type { AuthModuleOptions } from "./core/interfaces/auth-module-options.interface.js";
import type { AuthModuleExtrasOptions } from "./core/types/auth-module-extras-options.type.js";
import { authResolvers } from "./core/utils/auth-resolvers.util.js";
import { createAuthEnums } from "./core/utils/create-auth-enums.util.js";
import { createAuthPrimaryKeyHook } from "./core/utils/create-auth-primary-key-hook.util.js";
import { createOptionalAuthEntities } from "./core/utils/create-optional-auth-entities.util.js";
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
        if (features.oauthProvider?.enabled) {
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
          imports: [
            ...(authModule.imports ?? []),
            DatabaseModule.forFeatureAsync({
              inject: [BASE_MODULE_OPTIONS_TOKEN],
              useFactory: ({ primaryKey }: AuthModuleOptions) => {
                const entities = [
                  ...Object.values(authEntityMap),
                  ...createOptionalAuthEntities(features),
                ];
                return {
                  entities,
                  discovery: primaryKey && {
                    onMetadata: createAuthPrimaryKeyHook(entities, primaryKey),
                  },
                };
              },
            }),
            GraphQLModule.forFeature({ enums: createAuthEnums(features) }),
          ],
          providers: [
            ...(authModule.providers ?? []),
            ...authResolvers(features),
          ],
        };
      },
    )
    .build({});
