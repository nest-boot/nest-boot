import { Module } from "@nestjs/common";

import { ConfigService } from "./services/config.service.js";

/** Provides shared environment configuration to modules that import it. */
@Module({
  providers: [
    { provide: ConfigService, useFactory: () => ConfigService.instance },
  ],
  exports: [ConfigService],
})
export class ConfigModule {}
