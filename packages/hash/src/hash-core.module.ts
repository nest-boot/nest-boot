import { ConfigModule } from "@nest-boot/config";
import { Module } from "@nestjs/common";

import { HashService } from "./services/hash.service.js";

/** Internal singleton core module providing {@link HashService}. */
@Module({
  imports: [ConfigModule],
  providers: [HashService],
  exports: [HashService],
})
export class HashCoreModule {}
