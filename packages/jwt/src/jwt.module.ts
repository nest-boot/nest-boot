import { Module } from "@nestjs/common";

import { ConfigurableModuleClass } from "./jwt.module-definition.js";
import { JwtCoreModule } from "./jwt-core.module.js";

/**
 * Standalone JWT signing and verification module with database-backed key rotation.
 * Call `JwtModule.forRoot()` (or `forRootAsync()`) in the root module to mount the
 * public JWKS HTTP endpoint (or pass `jwks: false` to omit the controller).
 */
@Module({
  imports: [JwtCoreModule],
  exports: [JwtCoreModule],
})
export class JwtModule extends ConfigurableModuleClass {}
