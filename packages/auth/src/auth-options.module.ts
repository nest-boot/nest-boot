import { ConfigurableModuleBuilder, Module } from "@nestjs/common";

import type { AuthModuleOptions } from "./core/interfaces/auth-module-options.interface.js";

const { ConfigurableModuleClass, MODULE_OPTIONS_TOKEN: AUTH_RUNTIME_OPTIONS } =
  new ConfigurableModuleBuilder<AuthModuleOptions>().build();

export { AUTH_RUNTIME_OPTIONS };

/** Resolves a caller's async settings in their Nest injection scope. */
@Module({ exports: [AUTH_RUNTIME_OPTIONS] })
export class AuthOptionsModule extends ConfigurableModuleClass {}
