import { Field, Int, ObjectType } from "@nest-boot/graphql";

import { CountPrecision } from "../enums/count-precision.enum.js";
import { countComplexity } from "../utils/count-complexity.util.js";

/** A bounded count of the records matching a query. */
@ObjectType({
  complexity: countComplexity,
  description:
    "A bounded count of records matching a query, along with whether the count is exact or a lower bound.",
})
export class Count {
  @Field(() => Int, {
    complexity: 0,
    description: "Number of matching records counted up to the query bound.",
  })
  count!: number;

  @Field(() => CountPrecision, {
    complexity: 0,
    description:
      "Whether `count` is the exact total (`EXACT`) or a bounded lower limit (`AT_LEAST`).",
  })
  precision!: CountPrecision;
}
