import { ConfigurableModuleBuilder } from "@nest-boot/common";

import type { I18nModuleOptions } from "./interfaces/i18n-module-options.interface.js";

export const {
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN,
  OPTIONS_TYPE,
  ASYNC_OPTIONS_TYPE,
} = new ConfigurableModuleBuilder<I18nModuleOptions>()
  .setClassMethodName("forRoot")
  .build({});
