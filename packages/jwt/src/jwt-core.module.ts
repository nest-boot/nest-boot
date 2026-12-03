import { createDynamicController } from "@nest-boot/common";
import { ConfigModule } from "@nest-boot/config";
import { CryptModule } from "@nest-boot/crypt";
import { DatabaseModule } from "@nest-boot/database";
import { Module } from "@nestjs/common";

import { JwksController } from "./controllers/jwks.controller.js";
import { Jwk } from "./entities/jwk.entity.js";
import type { JwtModuleOptions } from "./interfaces/jwt-module-options.interface.js";
import { MODULE_OPTIONS_TOKEN } from "./jwt.module-definition.js";
import { JwtService } from "./services/jwt.service.js";
import { resolveJwksOptions } from "./utils/resolve-jwks-options.util.js";

const jwksController = createDynamicController(JwksController, {
  inject: [{ token: MODULE_OPTIONS_TOKEN, optional: true }],
  useFactory: (options?: JwtModuleOptions) => resolveJwksOptions(options?.jwks),
});

/** Singleton core module hosting JWT providers and the JWKS controller. */
@Module({
  imports: [
    ConfigModule,
    CryptModule,
    DatabaseModule,
    DatabaseModule.forFeature({ entities: [Jwk] }),
  ],
  controllers: [jwksController.controller],
  providers: [JwtService, jwksController.provider],
  exports: [JwtService],
})
export class JwtCoreModule {}
