import { type DynamicModule, Global, Module } from "@nestjs/common";

import {
  ASYNC_OPTIONS_TYPE,
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN,
  OPTIONS_TYPE,
} from "./crypt.module-definition.js";
import { CryptModuleOptions } from "./interfaces/crypt-module-options.interface.js";
import { CryptService } from "./services/crypt.service.js";
import { estimateEntropy } from "./utils/estimate-entropy.util.js";

/**
 * Module that provides encryption and decryption services using JWE (A256GCMKW + A256GCM).
 *
 * Uses HKDF to derive a 32-byte key from the secret, so secrets of any length are accepted.
 * @example
 * ```typescript
 * import { CryptModule } from '@nest-boot/crypt';
 *
 * @Module({
 *   imports: [
 *     CryptModule.forRoot({
 *       secret: process.env.CRYPT_SECRET
 *     }),
 *   ],
 * })
 * export class AppModule {}
 * ```
 *
 * Generate a secure secret:
 * ```bash
 * node --input-type=module -e "import { randomBytes } from 'node:crypto'; console.log(randomBytes(32).toString('base64url'))"
 * ```
 */
@Global()
@Module({
  providers: [
    {
      provide: CryptService,
      inject: [{ token: MODULE_OPTIONS_TOKEN, optional: true }],
      useFactory: (options?: CryptModuleOptions) => {
        const secret =
          options?.secret ?? process.env.CRYPT_SECRET ?? process.env.APP_SECRET;

        if (!secret) {
          throw new Error(
            "Crypt secret is required.\n" +
              "Set CRYPT_SECRET or APP_SECRET environment variable, or pass a secret option.\n" +
              "Generate a secure secret with:\n" +
              "  node --input-type=module -e \"import { randomBytes } from 'node:crypto'; console.log(randomBytes(32).toString('base64url'))\"",
          );
        }

        if (secret.length < 32) {
          throw new Error(
            "Crypt secret must be at least 32 characters long.\n" +
              "Set CRYPT_SECRET or APP_SECRET environment variable, or pass a secret option.\n" +
              "Generate a secure secret with:\n" +
              "  node --input-type=module -e \"import { randomBytes } from 'node:crypto'; console.log(randomBytes(32).toString('base64url'))\"",
          );
        }

        if (estimateEntropy(secret) < 120) {
          throw new Error(
            "Crypt secret appears low-entropy.\n" +
              "Use a randomly generated secret for production.\n" +
              "Generate a secure secret with:\n" +
              "  node --input-type=module -e \"import { randomBytes } from 'node:crypto'; console.log(randomBytes(32).toString('base64url'))\"",
          );
        }

        CryptService.init(secret);

        return CryptService.instance;
      },
    },
  ],
  exports: [CryptService],
})
export class CryptModule extends ConfigurableModuleClass {
  /**
   * Registers the CryptModule with the given options.
   * @param options - Configuration options including secret
   * @returns Dynamic module configuration
   */
  static override forRoot(options: typeof OPTIONS_TYPE = {}): DynamicModule {
    return super.forRoot(options);
  }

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
