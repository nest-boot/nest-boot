import { ConfigModule, ConfigService } from "@nest-boot/config";
import { CryptModule } from "@nest-boot/crypt";
import { DatabaseModule } from "@nest-boot/database";
import { Module } from "@nestjs/common";

import { MODULE_OPTIONS_TOKEN } from "./jwt.constants.js";
import { BASE_MODULE_OPTIONS_TOKEN } from "./jwt.module-definition.js";
import { JwkRepository } from "./repositories/jwk.repository.js";
import { JwtService } from "./services/jwt.service.js";
import { resolveJwtOptions } from "./utils/resolve-jwt-options.util.js";

/** Singleton core module hosting JWT signing/verification services and JWK persistence. */
@Module({
  imports: [ConfigModule, CryptModule, DatabaseModule],
  providers: [
    JwkRepository,
    {
      provide: MODULE_OPTIONS_TOKEN,
      inject: [
        { token: BASE_MODULE_OPTIONS_TOKEN, optional: true },
        ConfigService,
      ],
      useFactory: resolveJwtOptions,
    },
    JwtService,
  ],
  exports: [JwtService],
})
export class JwtCoreModule {}
