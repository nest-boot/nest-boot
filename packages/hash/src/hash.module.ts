import { type DynamicModule, Module } from "@nestjs/common";

import {
  ASYNC_OPTIONS_TYPE,
  ConfigurableModuleClass,
} from "./hash.module-definition.js";
import { HashCoreModule } from "./hash-core.module.js";

/** Module that provides password hashing services using Argon2. */
@Module({
  imports: [HashCoreModule],
  exports: [HashCoreModule],
})
export class HashModule extends ConfigurableModuleClass {
  /**
   * Registers the HashModule asynchronously with factory functions.
   * @param options - Async configuration options
   * @returns Dynamic module configuration
   */
  static override forRootAsync(
    options: typeof ASYNC_OPTIONS_TYPE,
  ): DynamicModule {
    return super.forRootAsync(options);
  }
}
