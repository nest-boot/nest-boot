import { ConfigurableModuleBuilder } from "@nest-boot/common";
import type { QueueOptions } from "@nest-boot/queue";

export const {
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN: BASE_MODULE_OPTIONS_TOKEN,
  OPTIONS_TYPE,
  ASYNC_OPTIONS_TYPE,
} = new ConfigurableModuleBuilder<QueueOptions>()
  .setClassMethodName("forRoot")
  .build({});
