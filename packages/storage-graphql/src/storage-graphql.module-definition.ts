import { ConfigurableModuleBuilder } from "@nest-boot/common";

import type { StorageGraphQLModuleOptions } from "./interfaces/storage-graphql-module-options.interface.js";

export const {
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN,
  OPTIONS_TYPE,
  ASYNC_OPTIONS_TYPE,
} = new ConfigurableModuleBuilder<StorageGraphQLModuleOptions>()
  .setClassMethodName("forRoot")
  .build();
