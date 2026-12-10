import { ConfigurableModuleBuilder } from "@nest-boot/common";

import type { ConfigRegistration } from "./types/config-registration.type.js";

export const {
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN: BASE_MODULE_OPTIONS_TOKEN,
  OPTIONS_TYPE,
  ASYNC_OPTIONS_TYPE,
} = new ConfigurableModuleBuilder<ConfigRegistration>()
  .setClassMethodName("forRoot")
  .build();
