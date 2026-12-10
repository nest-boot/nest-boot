import { Module } from "@nestjs/common";

import { ConfigurableModuleClass } from "./hash.module-definition.js";
import { HashCoreModule } from "./hash-core.module.js";

/** Module that provides password hashing services using Argon2. */
@Module({
  imports: [HashCoreModule],
  exports: [HashCoreModule],
})
export class HashModule extends ConfigurableModuleClass {}
