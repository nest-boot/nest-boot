import { ConfigurableModuleBuilder } from "@nest-boot/common";

import type { GraphQLLoggerModuleOptions } from "./interfaces/graphql-logger-module-options.interface.js";

export const {
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN: BASE_MODULE_OPTIONS_TOKEN,
  OPTIONS_TYPE,
  ASYNC_OPTIONS_TYPE,
} = new ConfigurableModuleBuilder<GraphQLLoggerModuleOptions>()
  .setClassMethodName("forRoot")
  .build({});
