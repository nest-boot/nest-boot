import { ConfigurableModuleBuilder } from "@nest-boot/common";

import type { CryptModuleOptions } from "./interfaces/crypt-module-options.interface.js";

export const {
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN: BASE_MODULE_OPTIONS_TOKEN,
  OPTIONS_TYPE,
  ASYNC_OPTIONS_TYPE,
} = new ConfigurableModuleBuilder<CryptModuleOptions>()
  .setClassMethodName("forRoot")
  .build({});
