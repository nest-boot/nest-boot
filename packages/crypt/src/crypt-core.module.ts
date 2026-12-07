import { ConfigModule, ConfigService } from "@nest-boot/config";
import { Module } from "@nestjs/common";

import { MODULE_OPTIONS_TOKEN } from "./crypt.constants.js";
import { BASE_MODULE_OPTIONS_TOKEN } from "./crypt.module-definition.js";
import type { CryptModuleOptions } from "./interfaces/crypt-module-options.interface.js";
import { CryptService } from "./services/crypt.service.js";
import { estimateEntropy } from "./utils/estimate-entropy.util.js";
import { resolveCryptOptions } from "./utils/resolve-crypt-options.util.js";

/** Internal singleton core module providing {@link CryptService}. */
@Module({
  imports: [ConfigModule],
  providers: [
    {
      provide: MODULE_OPTIONS_TOKEN,
      inject: [
        { token: BASE_MODULE_OPTIONS_TOKEN, optional: true },
        ConfigService,
      ],
      useFactory: resolveCryptOptions,
    },
    {
      provide: CryptService,
      inject: [MODULE_OPTIONS_TOKEN],
      useFactory: (options: CryptModuleOptions) => {
        const { secret } = options;

        if (!secret) {
          throw new Error(
            "Crypt secret is required.\n" +
              "Set CRYPT_SECRET or APP_SECRET environment variable, or pass a secret option.\n" +
              "Generate a secure secret with:\n  node --input-type=module -e \"import { randomBytes } from 'node:crypto'; console.log(randomBytes(32).toString('base64url'))\"",
          );
        }

        if (secret.length < 32) {
          throw new Error(
            "Crypt secret must be at least 32 characters long.\n" +
              "Set CRYPT_SECRET or APP_SECRET environment variable, or pass a secret option.\n" +
              "Generate a secure secret with:\n  node --input-type=module -e \"import { randomBytes } from 'node:crypto'; console.log(randomBytes(32).toString('base64url'))\"",
          );
        }

        if (estimateEntropy(secret) < 120) {
          throw new Error(
            "Crypt secret appears low-entropy.\n" +
              "Use a randomly generated secret for production.\n" +
              "Generate a secure secret with:\n  node --input-type=module -e \"import { randomBytes } from 'node:crypto'; console.log(randomBytes(32).toString('base64url'))\"",
          );
        }

        CryptService.init(secret);

        return CryptService.instance;
      },
    },
  ],
  exports: [CryptService],
})
export class CryptCoreModule {}
