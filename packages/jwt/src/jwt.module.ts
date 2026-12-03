import { Module } from "@nestjs/common";

import { ConfigurableModuleClass } from "./jwt.module-definition.js";
import { JwtCoreModule } from "./jwt-core.module.js";

/** Signs and verifies application JWTs using database-backed signing keys. */
@Module({
  imports: [JwtCoreModule],
  exports: [JwtCoreModule],
})
export class JwtModule extends ConfigurableModuleClass {}
