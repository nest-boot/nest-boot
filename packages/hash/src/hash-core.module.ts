import { ConfigModule, ConfigService } from "@nest-boot/config";
import { Module } from "@nestjs/common";

import { MODULE_OPTIONS_TOKEN } from "./hash.module-definition.js";
import type { HashModuleOptions } from "./interfaces/hash-module-options.interface.js";
import { HashService } from "./services/hash.service.js";
import { estimateEntropy } from "./utils/estimate-entropy.util.js";

/** Internal singleton core module providing {@link HashService}. */
@Module({
  imports: [ConfigModule],
  providers: [
    {
      provide: HashService,
      inject: [{ token: MODULE_OPTIONS_TOKEN, optional: true }, ConfigService],
      useFactory: (options?: HashModuleOptions) => {
        const secret =
          options?.secret ?? process.env.HASH_SECRET ?? process.env.APP_SECRET;

        if (!secret) {
          throw new Error(
            "Hash secret is required.\n" +
              "Set HASH_SECRET or APP_SECRET environment variable, or pass a secret option.\n" +
              "Generate a secure secret with:\n  node --input-type=module -e \"import { randomBytes } from 'node:crypto'; console.log(randomBytes(32).toString('base64url'))\"",
          );
        }

        if (secret.length < 32) {
          throw new Error(
            "Hash secret must be at least 32 characters long.\n" +
              "Set HASH_SECRET or APP_SECRET environment variable, or pass a secret option.\n" +
              "Generate a secure secret with:\n  node --input-type=module -e \"import { randomBytes } from 'node:crypto'; console.log(randomBytes(32).toString('base64url'))\"",
          );
        }

        if (estimateEntropy(secret) < 120) {
          throw new Error(
            "Hash secret appears low-entropy.\n" +
              "Use a randomly generated secret for production.\n" +
              "Generate a secure secret with:\n  node --input-type=module -e \"import { randomBytes } from 'node:crypto'; console.log(randomBytes(32).toString('base64url'))\"",
          );
        }

        HashService.init(secret);

        return HashService.instance;
      },
    },
  ],
  exports: [HashService],
})
export class HashCoreModule {}
