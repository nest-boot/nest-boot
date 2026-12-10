import { Module } from "@nestjs/common";

import { ConfigurableModuleClass } from "./crypt.module-definition.js";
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
export class CryptModule extends ConfigurableModuleClass {}
