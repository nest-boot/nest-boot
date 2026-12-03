import { ConfigurableModuleBuilder } from "@nest-boot/common";

import { DatabaseModuleOptions } from "./types/database-module-options.type.js";

export const {
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN: BASE_MODULE_OPTIONS_TOKEN,
  OPTIONS_TYPE,
  ASYNC_OPTIONS_TYPE,
} = new ConfigurableModuleBuilder<DatabaseModuleOptions>()
  .setClassMethodName("forRoot")
  .setExtras<{
    driverHint?: DatabaseModuleOptions["driver"];
  }>({ driverHint: undefined })
  .build();
