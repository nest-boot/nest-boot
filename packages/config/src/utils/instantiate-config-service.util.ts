import { type DynamicModule, type FactoryProvider } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

import { CONFIGURATION_LOADER } from "../config.constants.js";

const VALIDATED_ENV_LOADER = "VALIDATED_ENV_LOADER";

/**
 * Applies the providers produced by `@nestjs/config`'s `ConfigModule.forRoot`
 * onto the shared configuration host and returns the configured `ConfigService`.
 * @param dynamicModule - Dynamic module returned by `BaseConfigModule.forRoot`.
 * @param configHost - Shared internal configuration store (`CONFIGURATION_TOKEN`).
 * @returns Configured singleton `ConfigService` instance.
 */
export async function instantiateConfigService(
  dynamicModule: DynamicModule,
  configHost: Record<string, unknown>,
): Promise<ConfigService> {
  const isFactoryProvider = (provider: unknown): provider is FactoryProvider =>
    typeof provider === "object" &&
    provider !== null &&
    "provide" in provider &&
    "useFactory" in provider &&
    typeof (provider as FactoryProvider).useFactory === "function";

  const factories = (dynamicModule.providers ?? []).filter(isFactoryProvider);

  const customConfigProviders = factories.filter(
    (provider) =>
      provider.provide !== CONFIGURATION_LOADER &&
      provider.provide !== VALIDATED_ENV_LOADER &&
      provider.provide !== ConfigService,
  );

  const customConfigs = await Promise.all(
    customConfigProviders.map(
      async (provider) => await (provider.useFactory as () => unknown)(),
    ),
  );

  const validatedEnvLoader = factories.find(
    (provider) => provider.provide === VALIDATED_ENV_LOADER,
  );
  if (validatedEnvLoader) {
    await (validatedEnvLoader.useFactory as (host: unknown) => unknown)(
      configHost,
    );
  }

  const configLoader = factories.find(
    (provider) => provider.provide === CONFIGURATION_LOADER,
  );
  if (configLoader) {
    await (
      configLoader.useFactory as (host: unknown, ...items: unknown[]) => unknown
    )(configHost, ...customConfigs);
  }

  const serviceFactory = factories.find(
    (provider) => provider.provide === ConfigService,
  );
  const instance = new ConfigService(configHost);
  if (serviceFactory) {
    return (await (
      serviceFactory.useFactory as (
        service: ConfigService,
        loaded: { resolve: () => void },
      ) => unknown
    )(instance, { resolve: () => undefined })) as ConfigService;
  }

  return instance;
}
