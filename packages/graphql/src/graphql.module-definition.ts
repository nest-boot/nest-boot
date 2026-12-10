import { ConfigurableModuleBuilder } from "@nest-boot/common";

import { GraphQLModuleOptions } from "./types/graphql-module-options.type.js";

export const {
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN: BASE_MODULE_OPTIONS_TOKEN,
  OPTIONS_TYPE,
  ASYNC_OPTIONS_TYPE,
} = new ConfigurableModuleBuilder<GraphQLModuleOptions>()
  .setClassMethodName("forRoot")
  .build({});
