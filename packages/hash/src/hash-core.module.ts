import { ConfigModule, ConfigService } from "@nest-boot/config";
import { Module } from "@nestjs/common";

import { MODULE_OPTIONS_TOKEN } from "./hash.constants.js";
import { BASE_MODULE_OPTIONS_TOKEN } from "./hash.module-definition.js";
import { HashService } from "./services/hash.service.js";
import { resolveHashOptions } from "./utils/resolve-hash-options.util.js";

/** Internal singleton core module providing {@link HashService}. */
@Module({
  imports: [ConfigModule],
  providers: [
    {
      provide: MODULE_OPTIONS_TOKEN,
      inject: [
        { token: BASE_MODULE_OPTIONS_TOKEN, optional: true },
        ConfigService,
      ],
      useFactory: resolveHashOptions,
    },
    HashService,
  ],
  exports: [HashService],
})
export class HashCoreModule {}
