import { DatabaseModule } from "@nest-boot/database";
import { GraphQLModule } from "@nest-boot/graphql";
import { Module } from "@nestjs/common";

import { ConnectionManager } from "./connection.manager.js";
import { countPrecisionEnum } from "./enums/count-precision.enum.js";
import { orderDirectionEnum } from "./enums/order-direction.enum.js";

/** Singleton core module hosting {@link ConnectionManager}. */
@Module({
  imports: [
    GraphQLModule.forFeature({
      enums: [countPrecisionEnum, orderDirectionEnum],
    }),
    DatabaseModule,
  ],
  providers: [ConnectionManager],
  exports: [ConnectionManager],
})
export class GraphQLConnectionCoreModule {}
