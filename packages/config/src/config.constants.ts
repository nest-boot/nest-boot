/** Internal token injected by `@nestjs/config` to share loaded configuration values. */
export const CONFIGURATION_TOKEN = "CONFIGURATION_TOKEN";

/** Internal token used by `@nestjs/config` to merge partial namespace configurations. */
export const CONFIGURATION_LOADER = "CONFIGURATION_LOADER";

/** Internal alias token pointing to the singleton `ConfigService` from `ConfigCoreModule`. */
export const CONFIG_SERVICE_ALIAS = Symbol("CONFIG_SERVICE_ALIAS");

/** Internal token for resolved `ConfigModule` options. */
export const MODULE_OPTIONS_TOKEN = Symbol("CONFIG_MODULE_OPTIONS");
