import {
  type ConfigFactory,
  type ConfigFactoryKeyHost,
  type ConfigObject,
  getConfigToken,
} from "@nestjs/config";

import { ConfigModule } from "../config.module.js";

/**
 * Registers a namespaced configuration factory whose `asProvider()` helper
 * imports `@nest-boot/config`'s `ConfigModule.forFeature`.
 * @param token - Namespace key under which configuration values are registered.
 * @param configFactory - Factory returning the namespaced configuration object.
 * @returns Namespaced configuration factory with `.KEY` and `.asProvider()`.
 */
export function registerAs<
  TConfig extends ConfigObject,
  TFactory extends ConfigFactory = ConfigFactory<TConfig>,
>(
  token: string | symbol,
  configFactory: TFactory,
): TFactory & ConfigFactoryKeyHost<ReturnType<TFactory>> {
  const defineProperty = (key: string, value: unknown) => {
    Object.defineProperty(configFactory, key, {
      configurable: false,
      enumerable: false,
      value,
      writable: false,
    });
  };
  const key = getConfigToken(token);
  defineProperty("PARTIAL_CONFIGURATION_KEY", token);
  defineProperty("KEY", key);
  defineProperty("asProvider", () => ({
    imports: [ConfigModule.forFeature(configFactory)],
    useFactory: (config: ReturnType<TFactory>) => config,
    inject: [key],
  }));
  return configFactory as TFactory & ConfigFactoryKeyHost<ReturnType<TFactory>>;
}
