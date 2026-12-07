import { createDynamicController } from "@nest-boot/common";
import { ConfigModule, ConfigService } from "@nest-boot/config";
import { CryptModule } from "@nest-boot/crypt";
import { DatabaseModule } from "@nest-boot/database";
import { Module } from "@nestjs/common";

import { JwksController } from "./controllers/jwks.controller.js";
import { Jwk } from "./entities/jwk.entity.js";
import type { JwtModuleOptions } from "./interfaces/jwt-module-options.interface.js";
import { MODULE_OPTIONS_TOKEN } from "./jwt.constants.js";
import { BASE_MODULE_OPTIONS_TOKEN } from "./jwt.module-definition.js";
import { JwtService } from "./services/jwt.service.js";
import { resolveJwtOptions } from "./utils/resolve-jwt-options.util.js";

const jwksController = createDynamicController(JwksController, {
  inject: [MODULE_OPTIONS_TOKEN],
  useFactory: (options: JwtModuleOptions) => options.jwks ?? {},
});

/** Singleton core module hosting JWT providers and the JWKS controller. */
@Module({
  imports: [
    ConfigModule,
    CryptModule,
    DatabaseModule.forFeature({ entities: [Jwk] }),
  ],
  controllers: [jwksController.controller],
  providers: [
    {
      provide: MODULE_OPTIONS_TOKEN,
      inject: [
        { token: BASE_MODULE_OPTIONS_TOKEN, optional: true },
        ConfigService,
      ],
      useFactory: resolveJwtOptions,
    },
    JwtService,
    jwksController.provider,
  ],
  exports: [JwtService],
})
export class JwtCoreModule {}
