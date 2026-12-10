import { ConfigurableModuleBuilder } from "@nest-boot/common";

import type { MastraModuleOptions } from "./types/mastra-module-options.type.js";

export const {
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN: BASE_MODULE_OPTIONS_TOKEN,
  OPTIONS_TYPE,
  ASYNC_OPTIONS_TYPE,
} = new ConfigurableModuleBuilder<MastraModuleOptions>()
  .setClassMethodName("forRoot")
  .build({});
