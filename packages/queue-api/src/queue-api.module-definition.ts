import { ConfigurableModuleBuilder } from "@nest-boot/common";

import type { QueueApiModuleOptions } from "./interfaces/queue-api-module-options.interface.js";

export const {
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN: BASE_MODULE_OPTIONS_TOKEN,
  OPTIONS_TYPE,
  ASYNC_OPTIONS_TYPE,
} = new ConfigurableModuleBuilder<QueueApiModuleOptions>()
  .setClassMethodName("forRoot")
  .build();
