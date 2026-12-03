import { ConfigurableModuleBuilder } from "@nest-boot/common";
import { type RedisOptions } from "ioredis";

export const {
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN,
  OPTIONS_TYPE,
  ASYNC_OPTIONS_TYPE,
} = new ConfigurableModuleBuilder<RedisOptions>()
  .setClassMethodName("forRoot")
  .build();
