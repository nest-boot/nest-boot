import { GraphQLModule } from "@nest-boot/graphql";
import { Module } from "@nestjs/common";

import { ConnectionOrderValidator } from "./connection-order.validator.js";
import { CountPrecision } from "./enums/count-precision.enum.js";
import { OrderDirection } from "./enums/order-direction.enum.js";

/** Registers shared enums and checks sortable fields at schema startup. */
@Module({
  providers: [ConnectionOrderValidator],
  imports: [
    GraphQLModule.forFeature({
      enums: [CountPrecision, OrderDirection],
    }),
  ],
})
export class GraphQLConnectionModule {}
