import { ConfigurableModuleBuilder } from "@nest-boot/common";

import { type GraphQLRateLimitModuleOptions } from "./interfaces/index.js";

/**
 * Module definition for the GraphQL rate limit module.
 * @internal
 */
export const {
  /**
   * Base configurable module class.
   * @internal
   */
  ConfigurableModuleClass,
  /**
   * Module options injection token.
   * @internal
   */
  MODULE_OPTIONS_TOKEN: BASE_MODULE_OPTIONS_TOKEN,
  /**
   * Synchronous options type.
   * @internal
   */
  OPTIONS_TYPE,
  /**
   * Asynchronous options type.
   * @internal
   */
  ASYNC_OPTIONS_TYPE,
} = new ConfigurableModuleBuilder<GraphQLRateLimitModuleOptions>()
  .setClassMethodName("forRoot")
  .build({});
