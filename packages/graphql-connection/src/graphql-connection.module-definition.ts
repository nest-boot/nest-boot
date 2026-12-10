import { ConfigurableModuleBuilder } from "@nest-boot/common";

export const { ConfigurableModuleClass, OPTIONS_TYPE, ASYNC_OPTIONS_TYPE } =
  new ConfigurableModuleBuilder().setClassMethodName("forRoot").build({});
