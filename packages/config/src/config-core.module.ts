import { Module } from "@nestjs/common";
import {
  ConfigModule as BaseConfigModule,
  ConfigService,
} from "@nestjs/config";

import {
  CONFIG_SERVICE_ALIAS,
  CONFIGURATION_TOKEN,
  MODULE_OPTIONS_TOKEN,
} from "./config.constants.js";
import { BASE_MODULE_OPTIONS_TOKEN } from "./config.module-definition.js";
import type { ConfigModuleOptions } from "./types/config-module-options.type.js";
import { instantiateConfigService } from "./utils/instantiate-config-service.util.js";

/** Singleton core module loading environment files and providing `ConfigService`. */
@Module({
  providers: [
    {
      provide: CONFIGURATION_TOKEN,
      useFactory: (): Record<string, unknown> => ({}),
    },
    {
      provide: MODULE_OPTIONS_TOKEN,
      inject: [{ token: BASE_MODULE_OPTIONS_TOKEN, optional: true }],
      useFactory: (options?: ConfigModuleOptions): ConfigModuleOptions => {
        if (options && "load" in options && options.load !== undefined) {
          throw new Error(
            "ConfigModule.forRoot() / forRootAsync() does not accept `load`; register configuration factories with ConfigModule.forFeature(factory) instead.",
          );
        }

        return {
          envFilePath:
            process.env.NODE_ENV === "testing" ? ".testing.env" : ".env",
          expandVariables: true,
          cache: true,
          ...options,
        };
      },
    },
    {
      provide: ConfigService,
      inject: [CONFIGURATION_TOKEN, MODULE_OPTIONS_TOKEN],
      useFactory: async (
        configHost: Record<string, unknown>,
        resolvedOptions: ConfigModuleOptions,
      ): Promise<ConfigService> => {
        const dynamicModule = await BaseConfigModule.forRoot(resolvedOptions);
        return await instantiateConfigService(dynamicModule, configHost);
      },
    },
    {
      provide: CONFIG_SERVICE_ALIAS,
      useExisting: ConfigService,
    },
  ],
  exports: [CONFIGURATION_TOKEN, ConfigService, CONFIG_SERVICE_ALIAS],
})
export class ConfigCoreModule {}
