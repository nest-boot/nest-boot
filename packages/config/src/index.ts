export { ConfigModule } from "./config.module.js";
export type { ConfigModuleOptions } from "./types/config-module-options.type.js";
export { registerAs } from "./utils/register-as.util.js";
export {
  type ConfigChangeEvent,
  type ConfigFactory,
  type ConfigFactoryKeyHost,
  type ConfigGetOptions,
  type ConfigObject,
  ConfigService,
  type ConfigType,
  getConfigToken,
  getDefaultParser,
  type NoInferType,
  type Path,
  type PathValue,
} from "@nestjs/config";
