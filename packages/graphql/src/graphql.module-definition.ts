import { ConfigurableModuleBuilder } from "@nest-boot/common";

import type { GraphQLModuleOptions } from "./interfaces/graphql-module-options.interface.js";

export const {
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN: BASE_MODULE_OPTIONS_TOKEN,
  OPTIONS_TYPE,
  ASYNC_OPTIONS_TYPE,
} = new ConfigurableModuleBuilder<GraphQLModuleOptions>()
  .setClassMethodName("forRoot")
  .build({});
