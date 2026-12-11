import { Module } from "@nestjs/common";

import { DatabaseCoreModule } from "./database-core.module.js";

/** Exports driver aliases without placing them in the async configuration factory's module. */
@Module({ imports: [DatabaseCoreModule] })
export class DatabaseDriverModule {}
