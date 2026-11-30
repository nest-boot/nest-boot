import { ConfigurableModuleBuilder } from "@nestjs/common";

export const CUSTOM_FIELD_OWNERS = Symbol("CUSTOM_FIELD_OWNERS");
export const CUSTOM_FIELD_FEATURE_OWNERS = Symbol(
  "CUSTOM_FIELD_FEATURE_OWNERS",
);

export const { ConfigurableModuleClass } = new ConfigurableModuleBuilder<
  Record<string, never>
>()
  .setClassMethodName("forRoot")
  .build();
