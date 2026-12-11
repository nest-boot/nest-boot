import { ConfigurableModuleBuilder } from "@nest-boot/common";

export const { ConfigurableModuleClass } = new ConfigurableModuleBuilder<
  Record<string, never>
>()
  .setClassMethodName("forRoot")
  .build({});
