import { ConfigurableModuleBuilder } from "@nestjs/common";

import type { LoggerModuleOptions } from "./types/logger-module-options.type.js";

export const PINO_LOGGER = Symbol("PINO_LOGGER");

export const PINO_HTTP = Symbol("PINO_HTTP");

export const BINDINGS = Symbol("BINDINGS");

export const {
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN,
  OPTIONS_TYPE,
  ASYNC_OPTIONS_TYPE,
} = new ConfigurableModuleBuilder<LoggerModuleOptions>()
  .setClassMethodName("forRoot")
  .build();
