import { ConfigurableModuleBuilder } from "@nest-boot/common";

import type { TanStackStartModuleOptions } from "./interfaces/tan-stack-start-module-options.interface.js";

export const {
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN,
  OPTIONS_TYPE,
  ASYNC_OPTIONS_TYPE,
} = new ConfigurableModuleBuilder<TanStackStartModuleOptions>()
  .setClassMethodName("forRoot")
  .build({});
