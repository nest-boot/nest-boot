import { Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

import {
  CONFIG_SERVICE_ALIAS,
  CONFIGURATION_TOKEN,
} from "./config.constants.js";
import { BASE_MODULE_OPTIONS_TOKEN } from "./config.module-definition.js";
import type { ConfigRegistration } from "./types/config-registration.type.js";
import { instantiateConfigService } from "./utils/instantiate-config-service.util.js";
import { loadConfigEnvironment } from "./utils/load-config-environment.util.js";

/** Singleton core module loading environment files and providing `ConfigService`. */
@Module({
  providers: [
    {
      provide: CONFIGURATION_TOKEN,
      useFactory: (): Record<string, unknown> => ({}),
    },
    {
      provide: ConfigService,
      inject: [
        CONFIGURATION_TOKEN,
        { token: BASE_MODULE_OPTIONS_TOKEN, optional: true },
      ],
      useFactory: async (
        configHost: Record<string, unknown>,
        registration?: ConfigRegistration,
      ): Promise<ConfigService> => {
        const dynamicModule =
          registration?.environment ??
          (await loadConfigEnvironment(registration));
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
