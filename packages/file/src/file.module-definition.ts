import { ConfigurableModuleBuilder } from "@nest-boot/common";

import { type FileModuleOptions } from "./interfaces/file-module-options.interface.js";

export const {
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN: BASE_MODULE_OPTIONS_TOKEN,
  OPTIONS_TYPE,
  ASYNC_OPTIONS_TYPE,
} = new ConfigurableModuleBuilder<FileModuleOptions>()
  .setClassMethodName("forRoot")
  .build();
