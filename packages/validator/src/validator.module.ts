import { Module } from "@nestjs/common";

import { ConfigurableModuleClass } from "./validator.module-definition.js";
import { ValidatorCoreModule } from "./validator-core.module.js";

/**
 * Decorator-driven Zod validation module for NestJS DTOs.
 *
 * Registers the global Zod validation pipe via `APP_PIPE`. Call
 * `ValidatorModule.forRoot()` / `forRootAsync(...)` in `AppModule` and import
 * `ValidatorModule` directly in feature modules.
 */
@Module({
  imports: [ValidatorCoreModule],
  exports: [ValidatorCoreModule],
})
export class ValidatorModule extends ConfigurableModuleClass {}
