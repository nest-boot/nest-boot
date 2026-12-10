import { ConfigurableModuleBuilder } from "@nest-boot/common";

import type { HashModuleOptions } from "./interfaces/hash-module-options.interface.js";

export const {
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN: BASE_MODULE_OPTIONS_TOKEN,
  OPTIONS_TYPE,
  ASYNC_OPTIONS_TYPE,
} = new ConfigurableModuleBuilder<HashModuleOptions>()
  .setClassMethodName("forRoot")
  .build({});
