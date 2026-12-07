import { ConfigurableModuleBuilder } from "@nest-boot/common";

import type { HealthCheckModuleOptions } from "./interfaces/health-check-module-options.interface.js";

export const {
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN: BASE_MODULE_OPTIONS_TOKEN,
  OPTIONS_TYPE,
  ASYNC_OPTIONS_TYPE,
} = new ConfigurableModuleBuilder<HealthCheckModuleOptions>()
  .setClassMethodName("forRoot")
  .build();
