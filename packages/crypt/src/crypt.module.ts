import { type DynamicModule, Module } from "@nestjs/common";

import {
  ASYNC_OPTIONS_TYPE,
  ConfigurableModuleClass,
} from "./crypt.module-definition.js";
import { CryptCoreModule } from "./crypt-core.module.js";

/**
 * Module that provides encryption and decryption services using JWE (A256GCMKW + A256GCM).
 *
 * Uses HKDF to derive a 32-byte key from the secret, so secrets of any length are accepted.
 */
@Module({
  imports: [CryptCoreModule],
  exports: [CryptCoreModule],
})
export class CryptModule extends ConfigurableModuleClass {
  /**
   * Registers the CryptModule asynchronously with factory functions.
   * @param options - Async configuration options
   * @returns Dynamic module configuration
   */
  static override forRootAsync(
    options: typeof ASYNC_OPTIONS_TYPE,
  ): DynamicModule {
    return super.forRootAsync(options);
  }
}
