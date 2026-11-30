import { ConfigurableModuleBuilder } from "@nestjs/common";

import type { ScheduleModuleOptions } from "./interfaces/schedule-module-options.interface.js";

export const {
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN,
  OPTIONS_TYPE,
  ASYNC_OPTIONS_TYPE,
} = new ConfigurableModuleBuilder<ScheduleModuleOptions>()
  .setClassMethodName("forRoot")
  .build();
