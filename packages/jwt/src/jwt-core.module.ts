import { ConfigModule, ConfigService } from "@nest-boot/config";
import { CryptModule } from "@nest-boot/crypt";
import {
  DatabaseModule,
  type EntityPrimaryKeyOptions,
} from "@nest-boot/database";
import { Module } from "@nestjs/common";

import { Jwk } from "./entities/jwk.entity.js";
import { MODULE_OPTIONS_TOKEN } from "./jwt.constants.js";
import { BASE_MODULE_OPTIONS_TOKEN } from "./jwt.module-definition.js";
import { JwkRepository } from "./repositories/jwk.repository.js";
import { JwtService } from "./services/jwt.service.js";
import { resolveJwtOptions } from "./utils/resolve-jwt-options.util.js";

/** Singleton core module hosting JWT signing/verification services and JWK persistence. */
@Module({
  imports: [
    ConfigModule,
    CryptModule,
    DatabaseModule.forFeatureAsync({
      inject: [{ token: BASE_MODULE_OPTIONS_TOKEN, optional: true }],
      useFactory: (options?: EntityPrimaryKeyOptions) => ({
        entities: [Jwk],
        primaryKey: options?.primaryKey,
      }),
    }),
  ],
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
