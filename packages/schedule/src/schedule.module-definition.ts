import { ConfigurableModuleBuilder } from "@nest-boot/common";

import type { ScheduleModuleOptions } from "./interfaces/schedule-module-options.interface.js";

export const {
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN: BASE_MODULE_OPTIONS_TOKEN,
  OPTIONS_TYPE,
  ASYNC_OPTIONS_TYPE,
} = new ConfigurableModuleBuilder<ScheduleModuleOptions>()
  .setClassMethodName("forRoot")
  .build({});
