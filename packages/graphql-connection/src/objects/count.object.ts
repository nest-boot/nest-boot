import {
  Extensions,
  Field,
  fieldCostDefaults,
  Int,
  ObjectType,
} from "@nest-boot/graphql";

import { CountPrecision } from "../enums/count-precision.enum.js";
import { countCost } from "../utils/count-cost.util.js";

/** A bounded count of the records matching a query. */
@Extensions(
  fieldCostDefaults(({ filter }) => ({ cost: countCost(filter?.type) })),
)
@ObjectType({
  description:
    "A bounded count of records matching a query, along with whether the count is exact or a lower bound.",
})
export class Count {
  /** Maximum count reported as an exact value. */
  static readonly limit = 10_000;

  /**
   * @param count - Observed number of matches.
   * @returns The bounded count with the corresponding precision.
   */
  static from(count: number): Count {
    return {
      count: Math.min(count, Count.limit),
      precision:
        count > Count.limit ? CountPrecision.AT_LEAST : CountPrecision.EXACT,
    };
  }

  @Field(() => Int, {
    cost: 0,
    description: "Number of matching records counted up to the query bound.",
  })
  count!: number;

  @Field(() => CountPrecision, {
    cost: 0,
    description:
      "Whether `count` is the exact total (`EXACT`) or a bounded lower limit (`AT_LEAST`).",
  })
  precision!: CountPrecision;
}
