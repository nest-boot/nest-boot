import { ConfigurableModuleBuilder } from "@nest-boot/common";

import type { MailerModuleOptions } from "./types/mailer-module-options.type.js";

export const {
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN: BASE_MODULE_OPTIONS_TOKEN,
  OPTIONS_TYPE,
  ASYNC_OPTIONS_TYPE,
} = new ConfigurableModuleBuilder<MailerModuleOptions>()
  .setClassMethodName("forRoot")
  .build({});
