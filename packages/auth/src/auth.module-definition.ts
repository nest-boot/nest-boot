import { ConfigurableModuleBuilder } from "@nest-boot/common";

import { type AuthModuleOptions } from "./core/interfaces/auth-module-options.interface.js";

export const {
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN: BASE_MODULE_OPTIONS_TOKEN,
  OPTIONS_TYPE,
  ASYNC_OPTIONS_TYPE,
} = new ConfigurableModuleBuilder<AuthModuleOptions>()
  .setClassMethodName("forRoot")
  .build({});
