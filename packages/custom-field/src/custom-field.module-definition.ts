import { ConfigurableModuleBuilder } from "@nest-boot/common";

export const {
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN,
  OPTIONS_TYPE,
  ASYNC_OPTIONS_TYPE,
} = new ConfigurableModuleBuilder<Record<string, never>>()
  .setClassMethodName("forRoot")
  .build();
