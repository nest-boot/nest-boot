import { type DynamicModule, Module } from "@nestjs/common";
import {
  type ConfigFactory,
  ConfigModule as BaseConfigModule,
  ConfigService,
} from "@nestjs/config";

import {
  CONFIG_SERVICE_ALIAS,
  CONFIGURATION_LOADER,
} from "./config.constants.js";
import { ConfigurableModuleClass } from "./config.module-definition.js";
import { ConfigCoreModule } from "./config-core.module.js";
import { ConfigFeatureHostModule } from "./config-feature-host.module.js";

/**
 * Environment configuration module backed by `@nestjs/config`.
 *
 * Import `ConfigModule` directly in any module that injects `ConfigService` to use
 * Nest Boot's `.env` / `.testing.env` preset with variable expansion and caching,
 * override options at the application root with `ConfigModule.forRoot` /
 * `ConfigModule.forRootAsync`, or register namespaced factories via
 * `ConfigModule.forFeature`.
 */
@Module({
  imports: [ConfigCoreModule],
  exports: [ConfigCoreModule],
})
export class ConfigModule extends ConfigurableModuleClass {
  private static createFeatureHostModule() {
    class HostModule extends ConfigFeatureHostModule {}
    Module({})(HostModule);
    Object.defineProperty(HostModule, "name", {
      value: ConfigFeatureHostModule.name,
    });
    return HostModule;
  }

  /**
   * Registers a partial namespaced configuration factory and exports both
   * `ConfigService` and the factory's namespace token.
   * @param config - Namespaced or plain configuration factory.
   * @returns Scoped dynamic module importing `ConfigModule` and exporting the feature config.
   */
  static forFeature(config: ConfigFactory): DynamicModule {
    const base = BaseConfigModule.forFeature(config);
    const providers = (base.providers ?? [])
      .filter(
        (provider) =>
          !(
            typeof provider === "object" &&
            provider !== null &&
            "provide" in provider &&
            provider.provide === ConfigService
          ),
      )
      .map((provider) => {
        if (
          typeof provider === "object" &&
          provider !== null &&
          "provide" in provider &&
          "useFactory" in provider &&
          provider.provide !== CONFIGURATION_LOADER
        ) {
          const factory = provider.useFactory as () => unknown;
          return {
            ...provider,
            inject: [CONFIG_SERVICE_ALIAS],
            useFactory: async () => await factory(),
          };
        }
        return provider;
      });
    const exports = (base.exports ?? []).filter(
      (exported) => exported !== ConfigService,
    );

    return {
      module: this.createFeatureHostModule(),
      imports: [ConfigModule],
      providers: [
        ...providers,
        {
          provide: ConfigService,
          inject: [CONFIG_SERVICE_ALIAS, CONFIGURATION_LOADER],
          useFactory: (configService: ConfigService) => configService,
        },
      ],
      exports: [ConfigService, ...exports],
    };
  }
}
