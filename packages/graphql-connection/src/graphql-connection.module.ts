import { GraphQLModule } from "@nest-boot/graphql";
import { Module } from "@nestjs/common";

import { CountPrecision } from "./enums/count-precision.enum.js";
import { OrderDirection } from "./enums/order-direction.enum.js";

/** Registers shared connection enums once. */
@Module({
  imports: [
    GraphQLModule.forFeature({
      enums: [CountPrecision, OrderDirection],
    }),
  ],
})
export class GraphQLConnectionModule {}
