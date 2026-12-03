import { DatabaseModule } from "@nest-boot/database";
import { Module } from "@nestjs/common";

import { ConnectionManager } from "./connection.manager.js";

/** Singleton core module hosting {@link ConnectionManager}. */
@Module({
  imports: [DatabaseModule],
  providers: [ConnectionManager],
  exports: [ConnectionManager],
})
export class GraphQLConnectionCoreModule {}
